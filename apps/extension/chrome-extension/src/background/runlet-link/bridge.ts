import { createLogger } from "@runlet/extension-logger";
import { API_URL, extensionAuthStore } from "@runlet/extension-storage";
import {
  BROWSER_LINK_PING,
  BROWSER_LINK_PROTOCOL,
  BROWSER_LINK_ROUTE,
  type BrowserCall,
  type BrowserHello,
  type BrowserLinkOp,
  type BrowserResult
} from "@runlet/shared";

import { type OperationDeps, runOperation } from "./operations";

const logger = createLogger("RunletLink");

/** Under 30 s, so Chrome keeps the service worker alive while linked. */
const PING_MS = 20_000;
const MAX_BACKOFF_MS = 60_000;

function linkUrl() {
  return `${API_URL.replace(/^http/, "ws")}${BROWSER_LINK_ROUTE}`;
}

function browserName() {
  const brand = navigator.userAgent.match(/(Edg|Chrome)\/(\d+)/);
  const name = brand?.[1] === "Edg" ? "Edge" : "Chrome";
  return brand ? `${name} ${brand[2]}` : "Chrome";
}

/**
 * The extension's side of BrowserLink (apps/server/src/browser-link): one
 * WebSocket to the user's Runlet assistant while they are signed in. Runlet sends
 * browser operations over it; this runs them and sends the results back.
 */
export class RunletLink {
  private socket: WebSocket | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private backoff = 1000;
  private wanted = false;

  constructor(private readonly deps: OperationDeps) {}

  /** Connects if signed in; safe to call again (e.g. after sign-in). */
  async start() {
    this.wanted = true;
    if (this.socket) return;
    const token = await extensionAuthStore.getToken();
    if (!token) return;
    const socket = new WebSocket(linkUrl(), [BROWSER_LINK_PROTOCOL, token]);
    this.socket = socket;
    socket.addEventListener("open", () => {
      this.backoff = 1000;
      const hello: BrowserHello = {
        type: "hello",
        name: browserName(),
        version: chrome.runtime.getManifest().version
      };
      socket.send(JSON.stringify(hello));
      this.ping = setInterval(() => socket.send(BROWSER_LINK_PING), PING_MS);
      logger.info("linked to Runlet");
    });
    socket.addEventListener("message", (event) => {
      void this.handle(socket, String(event.data));
    });
    socket.addEventListener("close", (event) => {
      this.cleanup();
      logger.info("link closed", { code: event.code });
      // 1000 is a replacement by a newer link or our own stop().
      if (this.wanted && event.code !== 1000) this.reconnect();
    });
  }

  stop() {
    this.wanted = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.socket?.close(1000, "Signed out");
    this.cleanup();
  }

  private cleanup() {
    if (this.ping) clearInterval(this.ping);
    this.ping = null;
    this.socket = null;
  }

  private reconnect() {
    if (this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.start();
    }, this.backoff);
    this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF_MS);
  }

  private async handle(socket: WebSocket, data: string) {
    if (data === "pong") return;
    let call: BrowserCall;
    try {
      // Trust boundary: frames from the user's own Runlet deployment.
      call = JSON.parse(data) as BrowserCall;
    } catch {
      return;
    }
    if (call.type !== "call") return;
    let result: BrowserResult;
    try {
      const output = await runOperation(
        call.operation as BrowserLinkOp,
        call.params ?? {},
        this.deps
      );
      result = { type: "result", id: call.id, ok: true, result: output };
    } catch (error) {
      logger.warn("browser operation failed", call.operation, error);
      result = {
        type: "result",
        id: call.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(result));
    }
  }
}
