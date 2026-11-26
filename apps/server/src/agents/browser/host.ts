/**
 * Holds the signed-in user's extension socket and turns method calls into
 * commands over it. One instance per account (`google:<sub>`), named the same
 * way as `Assistant`, so a tool can reach it without trusting a client name.
 *
 * The Worker verifies and consumes the one-time ticket before routing here,
 * then passes the user id in a header; this class re-checks that it matches its
 * own name. It stores no page data: the browser is the source of truth.
 */

import {
  Agent,
  type Connection,
  type ConnectionContext,
  type WSMessage
} from "agents";

import {
  BROWSER_ERROR_CODES,
  EXTENSION_TICKET_TTL_SECONDS,
  type BrowserCapabilities,
  type BrowserCommand,
  type BrowserDriver,
  type BrowserErrorCode,
  type BrowserMethod,
  type BrowserTab,
  type PageText,
  type ScrapeTable
} from "@cot/shared";

const COMMAND_TIMEOUT_MS = 60_000;

const NO_CAPABILITIES: BrowserCapabilities = {
  screenshot: false,
  trustedInput: false,
  frames: false,
  scrape: false
};

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export type BrowserHostStatus = {
  connected: boolean;
  driver: BrowserDriver | null;
  capabilities: BrowserCapabilities;
  /** When the last hello/heartbeat arrived, or null if never. */
  lastSeen: number | null;
};

/** A command failed in a way the tool layer can explain to the model. */
class BrowserHostError extends Error {
  constructor(
    readonly code: BrowserErrorCode,
    message: string
  ) {
    super(message);
    this.name = "BrowserHostError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asErrorCode(value: unknown): BrowserErrorCode {
  // Trust boundary: the extension sends this code over the socket.
  return typeof value === "string" &&
    (BROWSER_ERROR_CODES as readonly string[]).includes(value)
    ? (value as BrowserErrorCode)
    : "failed";
}

export class BrowserHost extends Agent<Env> {
  private readonly pending = new Map<string, Pending>();
  private driver: BrowserDriver | null = null;
  private capabilities: BrowserCapabilities = NO_CAPABILITIES;
  private lastSeen = 0;

  override onStart() {
    this.ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS used_tickets (
        jti TEXT PRIMARY KEY,
        exp INTEGER NOT NULL
      )`
    );
  }

  /** The extension speaks its own frames, not the Agents protocol. */
  override shouldSendProtocolMessages(
    _connection: Connection,
    _context: ConnectionContext
  ) {
    return false;
  }

  override onConnect(connection: Connection, context: ConnectionContext) {
    const user = context.request.headers.get("x-cot-user-id");
    const expected = this.name.startsWith("google:")
      ? this.name.slice("google:".length)
      : "";
    if (!user || user !== expected) {
      connection.close(1008, "Wrong account");
      return;
    }

    this.driver = null;
    this.capabilities = NO_CAPABILITIES;
    this.lastSeen = Date.now();
  }

  override onMessage(_connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let frame: unknown;
    try {
      frame = JSON.parse(message);
    } catch {
      return;
    }
    if (!isRecord(frame)) return;

    if (frame.type === "heartbeat") {
      this.lastSeen = Date.now();
      return;
    }

    if (frame.type === "hello") {
      if (frame.driver === "chrome" || frame.driver === "firefox") {
        this.driver = frame.driver;
      }
      if (isRecord(frame.capabilities)) {
        const caps = frame.capabilities;
        this.capabilities = {
          screenshot: caps.screenshot === true,
          trustedInput: caps.trustedInput === true,
          frames: caps.frames === true,
          scrape: caps.scrape === true
        };
      }
      this.lastSeen = Date.now();
      return;
    }

    if (frame.type !== "result" || typeof frame.id !== "string") return;
    const call = this.pending.get(frame.id);
    if (!call) return;
    this.pending.delete(frame.id);
    clearTimeout(call.timer);

    if (frame.ok === true) {
      call.resolve(frame.result);
      return;
    }
    const error = isRecord(frame.error) ? frame.error : {};
    call.reject(
      new BrowserHostError(
        asErrorCode(error.code),
        typeof error.message === "string"
          ? error.message
          : "The browser command failed."
      )
    );
  }

  override onClose(connection: Connection) {
    // Only the last socket matters: closing an old one while a new one is up
    // must not fail the new socket's in-flight calls.
    for (const other of this.getConnections()) {
      if (other.id !== connection.id) return;
    }
    this.failPending("The browser extension disconnected.");
    this.driver = null;
    this.capabilities = NO_CAPABILITIES;
  }

  /** What the settings page and the tool gate read. */
  status(): BrowserHostStatus {
    return {
      connected: this.latest() !== null,
      driver: this.driver,
      capabilities: this.capabilities,
      lastSeen: this.lastSeen || null
    };
  }

  tabs(): Promise<BrowserTab[]> {
    return this.run<BrowserTab[]>("tabs", {});
  }

  /** The visible text of the active tab, for reading and summarising. */
  read(): Promise<PageText> {
    return this.run<PageText>("read", {});
  }

  /** One table from the active tab, largest first when no index is given. */
  scrape(
    params: {
      tableIndex?: number;
      maxRows?: number;
    } = {}
  ): Promise<ScrapeTable> {
    return this.run<ScrapeTable>("scrape", params);
  }

  /** Send one command and await its result. */
  async run<T>(
    method: BrowserMethod,
    params: Record<string, unknown>
  ): Promise<T> {
    const connection = this.latest();
    if (!connection) {
      throw new BrowserHostError(
        "not_connected",
        "The Chrome/Firefox extension is not connected. Open it, sign in, and try again."
      );
    }

    const id = crypto.randomUUID();
    return await new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new BrowserHostError(
            "timeout",
            `The browser did not answer ${method} in time.`
          )
        );
      }, COMMAND_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer
      });

      const command: BrowserCommand = {
        type: "command",
        id,
        method,
        params
      };
      try {
        connection.send(JSON.stringify(command));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(
          new BrowserHostError(
            "failed",
            `Could not reach the browser: ${String(error)}`
          )
        );
      }
    });
  }

  /** The most recent live connection, or null. */
  private latest(): Connection | null {
    let latest: Connection | null = null;
    for (const connection of this.getConnections()) latest = connection;
    return latest;
  }

  /**
   * Tickets are single-use for 60 seconds. The Worker calls this before it
   * forwards the upgrade, so a replay is a clean 401 instead of an open
   * socket that closes itself.
   */
  async consumeTicket(jti: string) {
    const now = Math.floor(Date.now() / 1000);
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM used_tickets WHERE exp < ?", now);
    const seen = sql
      .exec<{ jti: string }>("SELECT jti FROM used_tickets WHERE jti = ?", jti)
      .toArray();
    if (seen.length > 0) return false;
    sql.exec(
      "INSERT INTO used_tickets (jti, exp) VALUES (?, ?)",
      jti,
      now + EXTENSION_TICKET_TTL_SECONDS
    );
    return true;
  }

  private failPending(message: string) {
    for (const call of this.pending.values()) {
      clearTimeout(call.timer);
      call.reject(new BrowserHostError("not_connected", message));
    }
    this.pending.clear();
  }
}
