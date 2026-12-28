import { getAgentByName } from "agents";
import { DurableObject } from "cloudflare:workers";

import {
  BROWSER_LINK_PING,
  BROWSER_LINK_PONG,
  BROWSER_LINK_PROTOCOL,
  type BrowserCall,
  type BrowserClientFrame,
  type BrowserLinkStatus,
  type ServerEvent
} from "@runlet/shared";

import { log } from "../log/logger";

/** Stored on each socket, so it survives hibernation. */
type Attachment = {
  owner: string;
  name: string | null;
  version: string | null;
};

/** Set by route.ts: the Assistant (`google:<id>`) this link belongs to. */
export const OWNER_HEADER = "X-Runlet-Owner";

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/** Long enough for a page to load. */
const CALL_TIMEOUT_MS = 60_000;
const TAG = "browser";

/**
 * One per user (`google:<id>`): the WebSocket from their browser extension.
 * Chats call `call()` over Durable Object RPC; it sends the operation to the
 * extension and resolves with the extension's result. The socket hibernates
 * between calls, and pings are answered without waking the object.
 */
export class BrowserLink extends DurableObject<Env> {
  private readonly pending = new Map<string, Pending>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair(BROWSER_LINK_PING, BROWSER_LINK_PONG)
    );
  }

  /** The router has already checked the user; this accepts the socket. */
  override async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    // One browser at a time: a new connection replaces the old one.
    for (const old of this.ctx.getWebSockets(TAG)) {
      old.close(1000, "Replaced by a newer connection");
    }
    this.ctx.acceptWebSocket(pair[1], [TAG]);
    const attachment: Attachment = {
      owner: request.headers.get(OWNER_HEADER) ?? "",
      name: null,
      version: null
    };
    pair[1].serializeAttachment(attachment);
    return new Response(null, {
      status: 101,
      webSocket: pair[0],
      headers: { "Sec-WebSocket-Protocol": BROWSER_LINK_PROTOCOL }
    });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    let frame: BrowserClientFrame;
    try {
      // Trust boundary: the user's own extension; fields checked below.
      const text =
        typeof message === "string"
          ? message
          : new TextDecoder().decode(message);
      frame = JSON.parse(text) as BrowserClientFrame;
    } catch {
      return;
    }
    if (frame.type === "hello") {
      const attachment: Attachment = {
        owner: attachmentOf(ws)?.owner ?? "",
        name: frame.name.slice(0, 120),
        version: frame.version.slice(0, 40)
      };
      ws.serializeAttachment(attachment);
      this.announce(ws, this.status());
      return;
    }
    if (frame.type === "result") {
      const waiting = this.pending.get(frame.id);
      if (!waiting) return;
      this.pending.delete(frame.id);
      clearTimeout(waiting.timer);
      if (frame.ok) waiting.resolve(frame.result);
      else waiting.reject(new Error(frame.error));
    }
  }

  override webSocketClose(ws: WebSocket, code: number) {
    ws.close(code, "Closed");
    this.closed(ws);
  }

  override webSocketError(ws: WebSocket) {
    this.closed(ws);
  }

  status(): BrowserLinkStatus {
    return statusOf(this.socket());
  }

  /** Clients show the change unless a newer socket already took over. */
  private closed(ws: WebSocket) {
    const rest = this.ctx.getWebSockets(TAG).filter((open) => open !== ws);
    this.announce(ws, statusOf(rest.at(-1) ?? null));
  }

  /** Tells the owner's open clients, through their Assistant's socket. */
  private announce(ws: WebSocket, status: BrowserLinkStatus) {
    const owner = attachmentOf(ws)?.owner;
    if (!owner) return;
    const event: ServerEvent = { type: "browser", status };
    const send = async () => {
      const assistant = await getAgentByName(this.env.Assistant, owner);
      // The Agent's own broadcast, over RPC: every client socket it holds.
      await assistant.broadcast(JSON.stringify(event));
    };
    this.ctx.waitUntil(
      send().catch((error: unknown) => {
        // The indicator is late until the client asks again; nothing breaks.
        log.warn("browser", "Announcing the browser link failed", {
          error: String(error)
        });
      })
    );
  }

  /** Runs one operation in the user's browser. Throws when none is open. */
  async call(
    operation: string,
    params: Record<string, unknown>
  ): Promise<unknown> {
    const ws = this.socket();
    if (!ws) {
      throw new Error(
        "The browser extension isn't connected. Ask the user to open Chrome with the Runlet extension signed in."
      );
    }
    const call: BrowserCall = {
      type: "call",
      id: crypto.randomUUID(),
      operation,
      params
    };
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(call.id);
        log.warn("browser", "Browser call timed out", { operation });
        reject(new Error(`The browser didn't answer ${operation} in time.`));
      }, CALL_TIMEOUT_MS);
      this.pending.set(call.id, { resolve, reject, timer });
      ws.send(JSON.stringify(call));
    });
  }

  private socket(): WebSocket | null {
    return this.ctx.getWebSockets(TAG).at(-1) ?? null;
  }
}

function attachmentOf(ws: WebSocket) {
  // Trust boundary: written by this class in fetch and webSocketMessage.
  return ws.deserializeAttachment() as Attachment | null;
}

/** Name and version are null until the socket's hello. */
function statusOf(ws: WebSocket | null): BrowserLinkStatus {
  const info = ws ? attachmentOf(ws) : null;
  return {
    connected: ws !== null,
    name: info?.name ?? null,
    version: info?.version ?? null
  };
}
