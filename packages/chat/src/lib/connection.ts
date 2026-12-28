/**
 * How the chat reaches Runlet. The web app is served by Runlet itself, so the
 * defaults (same origin, session cookie) need no setup. Another host, such
 * as the browser extension's side panel, calls `configureConnection` once
 * at startup with Runlet's origin and its own credentials: a bearer token for
 * HTTP, and a fresh `SocketTicket` for each WebSocket (AUTH_ROUTES.ticket).
 */
export type RunletConnection = {
  /** e.g. "https://runlet.us"; "" for the page's own origin. */
  origin: string;
  /** Headers for HTTP calls, e.g. Authorization. */
  headers?: () => Promise<Record<string, string>>;
  /** Query for each socket (re)connect, e.g. `{ ticket }`. */
  socketQuery?: () => Promise<Record<string, string>>;
  /** Which client this is in Runlet's logs; "web" by default. */
  logSource?: "web" | "extension";
};

let connection: RunletConnection = { origin: "" };

export function configureConnection(next: RunletConnection) {
  connection = next;
}

export function logSource() {
  return connection.logSource ?? "web";
}

/** Whether calls go to another origin (no cookie, no sendBeacon). */
export function isCrossOrigin() {
  return connection.origin !== "";
}

/** Extra `useAgent` options for the configured origin. */
export function socketOptions() {
  if (!connection.origin) return {};
  return {
    host: new URL(connection.origin).host,
    query: connection.socketQuery,
    // Tickets last a minute; never reuse one for a later reconnect.
    cacheTtl: 20_000
  };
}

/** `fetch` against Runlet: paths resolve to its origin, with its headers. */
export async function runletFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(
    (await connection.headers?.()) ?? {}
  )) {
    headers.set(name, value);
  }
  const url = /^https?:/.test(path) ? path : `${connection.origin}${path}`;
  return await fetch(url, { ...init, headers });
}
