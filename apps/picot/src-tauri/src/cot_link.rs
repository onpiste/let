//! Link to the owner's Cot account: runs the `cot-link` sidecar (built from
//! the `@cot/desktop-link` package) and relays the settings page's commands.
//!
//! The sidecar signs in to Cot, serves this computer's tools (files, commands,
//! calendar, coding agents) as an MCP server on a loopback port, exposes it
//! through a Cloudflare Tunnel and registers it with Cot. It speaks one JSON
//! object per line over stdio (see `packages/desktop-link/src/stdio.ts`).
//!
//! Security boundary: only the desktop window reaches [`CotLink::call`] (the
//! HTTP routes require a trusted loopback request), and only the methods in
//! [`ALLOWED_METHODS`]. Nothing the agent does can change the policy or read
//! the vault key, which comes from the OS keychain and travels on stdin.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{ChildStdin, Command};
use tokio::sync::{oneshot, Mutex as AsyncMutex};

/// Commands the settings page may send. Everything else is refused here,
/// before it reaches the sidecar (which checks again).
pub const ALLOWED_METHODS: &[&str] = &[
    "getState",
    "signIn",
    "signOut",
    "rotateSecret",
    "mcpUrl",
    "setPolicy",
    "setOrigin",
    "setTunnel",
];

const KEYCHAIN_SERVICE: &str = "Picot";
const KEYCHAIN_ACCOUNT: &str = "cot-link-vault-key";
/// Sign-in waits for the browser, up to the sidecar's own five minutes.
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(330);
const CALL_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_RESTARTS: u32 = 5;

type Pending = HashMap<u64, oneshot::Sender<Result<Value, String>>>;

pub struct CotLinkConfig {
    /// The compiled sidecar; `None` when this build doesn't ship one.
    pub binary: Option<PathBuf>,
    pub data_dir: PathBuf,
    /// Default Cot deployment; the settings page can change it.
    pub origin: String,
}

#[derive(Clone)]
pub struct CotLink {
    inner: Arc<Inner>,
}

struct Inner {
    stdin: AsyncMutex<Option<ChildStdin>>,
    pending: Mutex<Pending>,
    next_id: AtomicU64,
    /// The sidecar's latest `LinkState`, or why there is none.
    state: Mutex<Value>,
}

/// Status shown while the sidecar isn't running.
fn unavailable(reason: &str) -> Value {
    json!({ "available": false, "error": reason })
}

impl CotLink {
    /// Starts the sidecar in the background. Failures show up in the state
    /// the settings page reads, never as a startup error for Picot itself.
    pub fn start(config: CotLinkConfig) -> Self {
        let link = Self {
            inner: Arc::new(Inner {
                stdin: AsyncMutex::new(None),
                pending: Mutex::new(HashMap::new()),
                next_id: AtomicU64::new(1),
                state: Mutex::new(unavailable("Starting…")),
            }),
        };
        let Some(binary) = config.binary.clone() else {
            link.set_state(unavailable(
                "This build has no Cot link. Run `bun run build:cot-link` and restart.",
            ));
            return link;
        };
        let key = match vault_key() {
            Ok(key) => key,
            Err(error) => {
                log::warn!("[cot-link] no keychain: {error}");
                link.set_state(unavailable(&format!(
                    "This system has no secure storage for the Cot sign-in token: {error}"
                )));
                return link;
            }
        };
        let supervised = link.clone();
        tauri::async_runtime::spawn(async move {
            supervised.supervise(binary, config, key).await;
        });
        link
    }

    /// The latest state for the settings page.
    pub fn state(&self) -> Value {
        self.inner
            .state
            .lock()
            .map(|state| state.clone())
            .unwrap_or_else(|_| unavailable("Cot link state is unavailable"))
    }

    /// Sends one command to the sidecar and waits for its answer.
    pub async fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        if !ALLOWED_METHODS.contains(&method) {
            return Err(format!("Unknown command: {method}"));
        }
        let id = self.inner.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.inner
            .pending
            .lock()
            .map_err(|_| "Cot link is unavailable".to_string())?
            .insert(id, tx);
        let frame = json!({ "id": id, "method": method, "params": params });
        if let Err(error) = self.write_line(&frame).await {
            self.take_pending(id);
            return Err(error);
        }
        let timeout = if method == "signIn" {
            SIGN_IN_TIMEOUT
        } else {
            CALL_TIMEOUT
        };
        match tokio::time::timeout(timeout, rx).await {
            Ok(Ok(result)) => result,
            Ok(Err(_)) => Err("The Cot link stopped.".into()),
            Err(_) => {
                self.take_pending(id);
                Err("The Cot link did not answer in time.".into())
            }
        }
    }

    async fn write_line(&self, frame: &Value) -> Result<(), String> {
        let mut guard = self.inner.stdin.lock().await;
        let stdin = guard.as_mut().ok_or("The Cot link is not running.")?;
        let mut line = frame.to_string();
        line.push('\n');
        stdin
            .write_all(line.as_bytes())
            .await
            .map_err(|error| format!("The Cot link is not running: {error}"))
    }

    fn take_pending(&self, id: u64) -> Option<oneshot::Sender<Result<Value, String>>> {
        self.inner.pending.lock().ok()?.remove(&id)
    }

    fn set_state(&self, state: Value) {
        if let Ok(mut current) = self.inner.state.lock() {
            *current = state;
        }
    }

    /// Runs the sidecar, restarting it with backoff if it exits.
    async fn supervise(&self, binary: PathBuf, config: CotLinkConfig, key: String) {
        for attempt in 0..=MAX_RESTARTS {
            if attempt > 0 {
                tokio::time::sleep(Duration::from_secs(2u64.pow(attempt))).await;
            }
            match self.run_once(&binary, &config, &key).await {
                Ok(()) => log::warn!("[cot-link] sidecar exited"),
                Err(error) => {
                    log::warn!("[cot-link] sidecar failed: {error}");
                    self.set_state(unavailable(&error));
                }
            }
        }
        log::error!("[cot-link] sidecar keeps exiting; giving up");
    }

    async fn run_once(
        &self,
        binary: &PathBuf,
        config: &CotLinkConfig,
        key: &str,
    ) -> Result<(), String> {
        let mut command = Command::new(binary);
        command
            .arg("--data-dir")
            .arg(&config.data_dir)
            .arg("--origin")
            .arg(&config.origin)
            .arg("--app-name")
            .arg("Picot")
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::inherit())
            .kill_on_drop(true);
        crate::appimage_env::scrub_tokio(&mut command);
        crate::windows_child::hide_console_tokio(&mut command);
        let mut child = command
            .spawn()
            .map_err(|error| format!("Could not start the Cot link: {error}"))?;
        let mut stdin = child.stdin.take().ok_or("The Cot link has no stdin.")?;
        let stdout = child.stdout.take().ok_or("The Cot link has no stdout.")?;
        let init = format!("{}\n", json!({ "type": "init", "key": key }));
        stdin
            .write_all(init.as_bytes())
            .await
            .map_err(|error| format!("Could not start the Cot link: {error}"))?;
        *self.inner.stdin.lock().await = Some(stdin);

        let mut lines = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if let Ok(frame) = serde_json::from_str::<Value>(&line) {
                self.handle_frame(frame);
            }
        }
        // stdout closed: the sidecar is gone. Fail whoever is still waiting.
        *self.inner.stdin.lock().await = None;
        let waiting: Vec<_> = self
            .inner
            .pending
            .lock()
            .map(|mut pending| pending.drain().map(|(_, tx)| tx).collect())
            .unwrap_or_default();
        for tx in waiting {
            let _ = tx.send(Err("The Cot link stopped.".into()));
        }
        let _ = child.wait().await;
        self.set_state(unavailable("The Cot link stopped; restarting…"));
        Ok(())
    }

    fn handle_frame(&self, frame: Value) {
        match apply_frame(&frame) {
            Frame::State(state) => self.set_state(state),
            Frame::Fatal(error) => self.set_state(unavailable(&error)),
            Frame::Reply(id, result) => {
                if let Some(tx) = self.take_pending(id) {
                    let _ = tx.send(result);
                }
            }
            Frame::Other => {}
        }
    }
}

#[derive(Debug, PartialEq)]
enum Frame {
    State(Value),
    Fatal(String),
    Reply(u64, Result<Value, String>),
    Other,
}

/// Classifies one frame from the sidecar.
fn apply_frame(frame: &Value) -> Frame {
    if let Some(id) = frame.get("id").and_then(Value::as_u64) {
        let result = if frame.get("ok").and_then(Value::as_bool) == Some(true) {
            Ok(frame.get("result").cloned().unwrap_or(Value::Null))
        } else {
            Err(frame
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("The Cot link refused the command.")
                .to_string())
        };
        return Frame::Reply(id, result);
    }
    match frame.get("type").and_then(Value::as_str) {
        Some("state") => {
            let mut state = frame.get("state").cloned().unwrap_or(Value::Null);
            if let Some(object) = state.as_object_mut() {
                object.insert("available".into(), Value::Bool(true));
            }
            Frame::State(state)
        }
        Some("fatal") => Frame::Fatal(
            frame
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("The Cot link failed to start.")
                .to_string(),
        ),
        _ => Frame::Other,
    }
}

/// The vault key from the OS keychain, created on first use (64 hex chars).
fn vault_key() -> Result<String, String> {
    let entry = keyring::Entry::new(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
        .map_err(|error| error.to_string())?;
    match entry.get_password() {
        Ok(key) if is_hex_key(&key) => Ok(key),
        Ok(_) | Err(keyring::Error::NoEntry) => {
            let mut bytes = [0u8; 32];
            rand::RngCore::fill_bytes(&mut rand::rngs::OsRng, &mut bytes);
            let key = hex::encode(bytes);
            entry
                .set_password(&key)
                .map_err(|error| error.to_string())?;
            Ok(key)
        }
        Err(error) => Err(error.to_string()),
    }
}

fn is_hex_key(key: &str) -> bool {
    key.len() == 64 && key.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Where the sidecar binary is: bundled next to `pi`, or in the source tree
/// during `tauri dev`.
pub fn find_binary(resource_dir: Option<PathBuf>) -> Option<PathBuf> {
    let name = if cfg!(windows) {
        "cot-link.exe"
    } else {
        "cot-link"
    };
    let bundled = resource_dir.map(|dir| dir.join("cot-link").join(name));
    let dev = cfg!(debug_assertions).then(|| {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("cot-link")
            .join(name)
    });
    bundled.into_iter().chain(dev).find(|path| path.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_replies_state_and_fatal_frames() {
        assert_eq!(
            apply_frame(&json!({ "id": 3, "ok": true, "result": { "a": 1 } })),
            Frame::Reply(3, Ok(json!({ "a": 1 })))
        );
        assert_eq!(
            apply_frame(&json!({ "id": 4, "ok": false, "error": "nope" })),
            Frame::Reply(4, Err("nope".into()))
        );
        assert_eq!(
            apply_frame(&json!({ "type": "state", "state": { "origin": "x" } })),
            Frame::State(json!({ "origin": "x", "available": true }))
        );
        assert_eq!(
            apply_frame(&json!({ "type": "fatal", "error": "bad" })),
            Frame::Fatal("bad".into())
        );
        assert_eq!(apply_frame(&json!({ "type": "ready" })), Frame::Other);
    }

    #[test]
    fn checks_the_keychain_value_shape() {
        assert!(is_hex_key(&"ab".repeat(32)));
        assert!(!is_hex_key("short"));
        assert!(!is_hex_key(&"zz".repeat(32)));
    }

    #[tokio::test]
    async fn refuses_unknown_methods_without_a_sidecar() {
        let link = CotLink::start(CotLinkConfig {
            binary: None,
            data_dir: PathBuf::from("/nonexistent"),
            origin: "https://example.com".into(),
        });
        assert_eq!(link.state()["available"], json!(false));
        assert_eq!(
            link.call("readVault", Value::Null).await,
            Err("Unknown command: readVault".into())
        );
        assert!(link.call("getState", Value::Null).await.is_err());
    }
}
