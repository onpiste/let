//! Lets Cot drive Picot: the Cot link sidecar's `picot_*` MCP tools call the
//! `/v2/remote-control` routes (see `host_server.rs`) to start a task in a
//! project, follow it, add to it and stop it.
//!
//! Security boundary: the routes need a trusted loopback request **and** the
//! per-launch token below, which only the sidecar receives (on its stdin). A
//! web page can't send it, a paired phone can't reach loopback, and the
//! owner can turn the tools off in Settings → Cot.

use axum::http::HeaderMap;
use serde_json::{json, Value};
use subtle::ConstantTimeEq;

pub const TOKEN_HEADER: &str = "x-picot-control";
/// How many recent messages a read returns by default, and at most.
pub const DEFAULT_MESSAGES: usize = 12;
pub const MAX_MESSAGES: usize = 50;

/// The per-launch secret the sidecar presents. Managed as Tauri state.
pub struct RemoteControlToken(pub String);

impl RemoteControlToken {
    pub fn generate() -> Self {
        let mut bytes = [0u8; 32];
        rand::RngCore::fill_bytes(&mut rand::rngs::OsRng, &mut bytes);
        Self(hex::encode(bytes))
    }

    pub fn accepts(&self, headers: &HeaderMap) -> bool {
        headers
            .get(TOKEN_HEADER)
            .and_then(|value| value.to_str().ok())
            .is_some_and(|given| given.as_bytes().ct_eq(self.0.as_bytes()).into())
    }
}

/// The pi RPC command that adds `message` to a session: a new turn when it is
/// idle, a follow-up queued after the current turn while it works.
pub fn message_command(message: &str, streaming: bool) -> Value {
    if streaming {
        json!({ "type": "follow_up", "message": message })
    } else {
        json!({ "type": "prompt", "message": message })
    }
}

/// The last `limit` messages of a `get_messages` response.
pub fn recent_messages(response: &Value, limit: usize) -> Vec<Value> {
    let messages = response
        .pointer("/data/messages")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let skip = messages.len().saturating_sub(limit.clamp(1, MAX_MESSAGES));
    messages.into_iter().skip(skip).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn accepts_only_the_exact_token() {
        let token = RemoteControlToken("abc".into());
        let mut headers = HeaderMap::new();
        assert!(!token.accepts(&headers));
        headers.insert(TOKEN_HEADER, HeaderValue::from_static("abd"));
        assert!(!token.accepts(&headers));
        headers.insert(TOKEN_HEADER, HeaderValue::from_static("abc"));
        assert!(token.accepts(&headers));
        assert_eq!(RemoteControlToken::generate().0.len(), 64);
    }

    #[test]
    fn queues_messages_while_a_turn_runs() {
        assert_eq!(message_command("hi", false)["type"], "prompt");
        assert_eq!(message_command("hi", true)["type"], "follow_up");
    }

    #[test]
    fn keeps_the_most_recent_messages() {
        let response = json!({ "data": { "messages": [1, 2, 3, 4, 5] } });
        assert_eq!(recent_messages(&response, 2), vec![json!(4), json!(5)]);
        assert_eq!(recent_messages(&json!({}), 5), Vec::<Value>::new());
        assert_eq!(recent_messages(&response, 0), vec![json!(5)]);
    }
}
