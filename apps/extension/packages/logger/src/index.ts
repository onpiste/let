/**
 * The extension's logger. Every line goes to the console; warnings and
 * errors also go to Runlet's unified logs (`bun run logs --source extension`)
 * when the deployment has DEV_LOGS on, like the web and iOS clients do
 * (apps/web/src/lib/dev-log.ts). Debug and info lines stay local: they can
 * hold page and chat text, which must not reach Workers Logs.
 */

import {
  DEV_LOG_ROUTES,
  type DevLogStatus,
  errorData,
  type LogEntry,
  MAX_LOG_BATCH
} from "@runlet/shared";

interface Logger {
  debug: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warning: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

/** Replaced at build time by @runlet/extension-vite-config. */
declare const __DEV__: boolean | undefined;
declare const __RUNLET_URL__: string | undefined;

const isDev = typeof __DEV__ === "boolean" && __DEV__;
const runletUrl = typeof __RUNLET_URL__ === "string" ? __RUNLET_URL__ : "";
const session = crypto.randomUUID();
const FLUSH_MS = 5000;
const MAX_QUEUE = 200;

/** null until /dev/status answers; lines wait in the queue until then. */
let enabled: boolean | null = null;
let statusRequested = false;
let queue: LogEntry[] = [];
let flushTimer: ReturnType<typeof setInterval> | null = null;

/** The Runlet bearer token, read straight from storage (no storage import). */
async function runletToken(): Promise<string | null> {
  try {
    const stored = await chrome.storage.local.get("extension-auth");
    // Trust boundary: our own ExtensionAuthData in chrome.storage.
    const auth = stored["extension-auth"] as
      | { token?: string; tokenExpiry?: number }
      | undefined;
    return auth?.token && (auth.tokenExpiry ?? 0) > Date.now()
      ? auth.token
      : null;
  } catch {
    return null;
  }
}

async function flush() {
  if (!enabled || queue.length === 0) return;
  const token = await runletToken();
  // Signed out: the Worker only takes client lines from a signed-in user.
  if (!token) return;
  const entries = queue.slice(0, MAX_LOG_BATCH);
  queue = queue.slice(MAX_LOG_BATCH);
  void fetch(`${runletUrl}${DEV_LOG_ROUTES.ingest}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ entries })
  }).catch(() => {});
}

function start() {
  if (statusRequested || !runletUrl || typeof chrome === "undefined") return;
  // Lines queue while this is pending; `enabled` stays null until it answers.
  statusRequested = true;
  fetch(`${runletUrl}${DEV_LOG_ROUTES.status}`)
    // Trust boundary: the Worker's JSON response.
    .then(async (res) => (res.ok ? ((await res.json()) as DevLogStatus) : null))
    .catch(() => null)
    .then((status) => {
      enabled = status?.enabled === true;
      if (!enabled) {
        queue = [];
        return;
      }
      flushTimer ??= setInterval(() => void flush(), FLUSH_MS);
      void flush();
    })
    .catch(() => {});
}

function message(args: unknown[]) {
  return args
    .filter((arg) => !(arg instanceof Error))
    .map((arg) => {
      if (typeof arg === "string") return arg;
      try {
        return JSON.stringify(arg);
      } catch {
        return String(arg);
      }
    })
    .join(" ");
}

function send(level: "warn" | "error", scope: string, args: unknown[]) {
  start();
  if (enabled === false) return;
  const error = args.find((arg) => arg instanceof Error);
  queue.push({
    ts: new Date().toISOString(),
    level,
    source: "extension",
    scope,
    msg: message(args) || (error ? String(error) : level),
    session,
    ...(error ? { data: { error: errorData(error) } } : {})
  });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
}

/** A logger for one area (its `scope` in Runlet's logs). */
export function createLogger(namespace: string): Logger {
  const prefix = `[${namespace}]`;
  // Bound console methods keep the caller's file and line in DevTools.
  const debug = console.debug.bind(console, prefix);
  const info = console.info.bind(console, prefix);
  const warnConsole = console.warn.bind(console, prefix);
  const errorConsole = console.error.bind(console, prefix);
  const warn = (...args: unknown[]) => {
    warnConsole(...args);
    send("warn", namespace, args);
  };
  return {
    debug: isDev ? debug : () => {},
    info,
    warning: warn,
    warn,
    error: (...args: unknown[]) => {
      errorConsole(...args);
      send("error", namespace, args);
    }
  };
}

export type { Logger };
