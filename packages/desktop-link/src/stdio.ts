import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

import type { LinkState } from "./state";

/**
 * The sidecar protocol, one JSON object per line.
 *
 * In (stdin):  first `{"type":"init","key":"<64 hex chars>"}`, then
 *              `{"id":1,"method":"signIn","params":{…}}` requests.
 * Out (stdout): `{"type":"ready"}` once started, `{"type":"state",…}` on every
 *              change, and `{"id":1,"ok":true,"result":…}` or
 *              `{"id":1,"ok":false,"error":"…"}` per request.
 *
 * The host (Picot's Rust process) is the only writer of stdin, and it only
 * forwards commands from the desktop window, never from a tool call.
 */
export type StdioLink = {
  run: (method: string, params: unknown) => Promise<unknown>;
  stop: () => Promise<void>;
};

export type StdioOptions = {
  input: Readable;
  output: Writable;
  /** Starts the link once the key arrives; `emit` publishes state. */
  start: (key: Buffer, emit: (state: LinkState) => void) => Promise<StdioLink>;
};

type Request = { id: number; method: string; params?: unknown };

function parseLine(line: string): unknown {
  try {
    // Trust boundary: the host's own frames, still checked below.
    return JSON.parse(line) as unknown;
  } catch {
    return null;
  }
}

function isRequest(value: unknown): value is Request {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "number" && typeof v.method === "string";
}

function initKey(value: unknown): Buffer | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.type !== "init" || typeof v.key !== "string") return null;
  return /^[0-9a-f]{64}$/i.test(v.key) ? Buffer.from(v.key, "hex") : null;
}

/** Serves the protocol until stdin closes (the host quit or died). */
export function serveStdio({ input, output, start }: StdioOptions) {
  const send = (frame: unknown) => output.write(`${JSON.stringify(frame)}\n`);
  const lines = createInterface({ input, crlfDelay: Infinity });
  let link: Promise<StdioLink> | null = null;

  lines.on("line", (line) => {
    const frame = parseLine(line);
    if (link === null) {
      const key = initKey(frame);
      if (!key) {
        send({ type: "fatal", error: "The first frame must be init." });
        lines.close();
        return;
      }
      link = start(key, (state) => send({ type: "state", state }));
      link.then(
        () => send({ type: "ready" }),
        (error: unknown) => {
          send({ type: "fatal", error: String(error) });
          lines.close();
        }
      );
      return;
    }
    if (!isRequest(frame)) return;
    void link
      .then((l) => l.run(frame.method, frame.params))
      .then(
        (result) => send({ id: frame.id, ok: true, result: result ?? null }),
        (error: unknown) =>
          send({
            id: frame.id,
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          })
      );
  });

  return new Promise<void>((resolve) => {
    lines.once("close", () => {
      if (link === null) {
        resolve();
        return;
      }
      void link
        .then((l) => l.stop())
        .catch(() => {})
        .finally(resolve);
    });
  });
}
