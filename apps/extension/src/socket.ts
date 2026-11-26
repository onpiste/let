/**
 * The extension's one outbound socket to Cot. It trades the stored session
 * for a one-time ticket, keeps the connection alive, reconnects, and turns
 * incoming commands into page reads.
 */

import browser from "webextension-polyfill";

import type { BrowserResult, ExtensionHello } from "@cot/shared";

import { runCommand } from "./browser";
import { getConfig, SESSION_KEY, setStatus } from "./config";
import { challengeFor, randomVerifier } from "./pkce";
import { asMethod, CommandError, hello, isRecord } from "./protocol";

const ALARM = "cot-reconnect";
const HEARTBEAT_MS = 20_000;
const RECONNECT_MS = 5_000;

let socket: WebSocket | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
let reconnect: ReturnType<typeof setTimeout> | null = null;
let generation = 0;

type Sent = ExtensionHello | { type: "heartbeat" } | BrowserResult;

function send(message: Sent) {
  if (socket?.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(message));
}

function replyError(id: string, code: CommandError["code"], message: string) {
  send({
    type: "result",
    id,
    ok: false,
    error: { code, message }
  });
}

async function handleFrame(value: unknown) {
  if (!isRecord(value) || value.type !== "command") return;
  const id = value.id;
  if (typeof id !== "string") return;
  const method = asMethod(value.method);
  if (!method) {
    replyError(id, "unsupported", "Unknown browser command.");
    return;
  }
  const params = isRecord(value.params) ? value.params : {};
  try {
    const result = await runCommand(method, params);
    send({ type: "result", id, ok: true, result });
  } catch (error) {
    const code =
      error instanceof CommandError ? error.code : ("failed" as const);
    replyError(id, code, String(error));
  }
}

function clearTimers() {
  if (heartbeat !== null) clearInterval(heartbeat);
  heartbeat = null;
  if (reconnect !== null) clearTimeout(reconnect);
  reconnect = null;
}

function closeSocket() {
  clearTimers();
  if (socket !== null) {
    socket.close();
    socket = null;
  }
}

function scheduleReconnect(run: number) {
  if (run !== generation) return;
  if (reconnect !== null) clearTimeout(reconnect);
  reconnect = setTimeout(() => {
    reconnect = null;
    if (run === generation) void connect();
  }, RECONNECT_MS);
}

export async function connect() {
  const run = ++generation;
  closeSocket();

  const { origin, session } = await getConfig();
  if (!session) {
    await setStatus("disconnected", "Sign in with your Cot account.");
    return;
  }

  await setStatus("connecting", "Requesting a one-time ticket…");
  let ticket: string;
  try {
    const response = await fetch(`${origin}/auth/extension-ticket`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session}` }
    });
    if (response.status === 401) {
      await setStatus("error", "Sign in again to reconnect Cot.");
      return;
    }
    if (!response.ok) {
      throw new Error(`Ticket request failed (${response.status}).`);
    }
    const body: unknown = await response.json();
    if (!isRecord(body) || typeof body.ticket !== "string") {
      throw new Error("The ticket response was malformed.");
    }
    ticket = body.ticket;
  } catch (error) {
    await setStatus("error", String(error));
    scheduleReconnect(run);
    return;
  }

  if (run !== generation) return;
  const url = new URL(`${origin}/extension`);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("ticket", ticket);

  const ws = new WebSocket(url);
  socket = ws;
  ws.addEventListener("open", () => {
    if (run !== generation) return;
    void setStatus("connected", "Connected to Cot.");
    ws.send(JSON.stringify(hello()));
    heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      }
    }, HEARTBEAT_MS);
  });
  ws.addEventListener("message", (event) => {
    if (typeof event.data !== "string") return;
    let frame: unknown;
    try {
      frame = JSON.parse(event.data);
    } catch {
      return;
    }
    void handleFrame(frame);
  });
  ws.addEventListener("close", () => {
    if (socket === ws) socket = null;
    if (run !== generation) return;
    void setStatus("disconnected", "Disconnected from Cot.");
    scheduleReconnect(run);
  });
  ws.addEventListener("error", () => {
    ws.close();
  });
}

async function launchAuthFlow(url: string) {
  const result = await browser.identity.launchWebAuthFlow({
    url,
    interactive: true
  });
  if (!result) throw new Error("Sign-in was cancelled.");
  return result;
}

export async function signIn() {
  const { origin } = await getConfig();
  try {
    await setStatus("connecting", "Opening Cot sign-in…");
    const verifier = randomVerifier();
    const challenge = await challengeFor(verifier);
    const redirect = browser.identity.getRedirectURL();
    const url = new URL("/auth/login", origin);
    url.searchParams.set("redirect_uri", redirect);
    url.searchParams.set("code_challenge", challenge);

    const result = await launchAuthFlow(url.toString());
    const code = new URL(result).searchParams.get("code");
    if (!code) throw new Error("Cot did not return a sign-in code.");

    const response = await fetch(new URL("/auth/token", origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, codeVerifier: verifier })
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      const message =
        isRecord(body) && typeof body.error === "string"
          ? body.error
          : `Sign-in failed (${response.status}).`;
      throw new Error(message);
    }
    if (!isRecord(body) || typeof body.token !== "string") {
      throw new Error("The sign-in response was malformed.");
    }
    await browser.storage.local.set({ [SESSION_KEY]: body.token });
    await connect();
  } catch (error) {
    await setStatus("error", String(error));
  }
}

export async function signOut() {
  generation += 1;
  closeSocket();
  await browser.storage.local.remove(SESSION_KEY);
  await setStatus("disconnected", "Signed out.");
}

/** Whether a socket is currently held (used by the reconnect alarm). */
export function isConnected() {
  return socket !== null;
}

export { ALARM };
