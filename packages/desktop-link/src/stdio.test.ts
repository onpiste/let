import { PassThrough } from "node:stream";

import { describe, expect, it, vi } from "vitest";

import type { LinkState } from "./state";
import { serveStdio, type StdioLink } from "./stdio";

const KEY = "ab".repeat(32);

function harness(link: Partial<StdioLink> = {}) {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames: unknown[] = [];
  let buffer = "";
  output.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) frames.push(JSON.parse(line));
  });
  const stop = vi.fn(async () => {});
  const start = vi.fn(
    async (_key: Buffer, emit: (state: LinkState) => void) => {
      emit({ origin: "https://example.com" } as LinkState);
      return {
        run: async (method: string) => {
          if (method === "boom") throw new Error("it broke");
          return { echoed: method };
        },
        stop,
        ...link
      };
    }
  );
  const done = serveStdio({ input, output, start });
  const write = (frame: unknown) => input.write(`${JSON.stringify(frame)}\n`);
  const settle = () => new Promise((r) => setTimeout(r, 10));
  return { input, frames, start, stop, done, write, settle };
}

describe("serveStdio", () => {
  it("starts on init, then answers requests by id", async () => {
    const h = harness();
    h.write({ type: "init", key: KEY });
    await h.settle();
    expect(h.start.mock.calls[0]?.[0]).toEqual(Buffer.from(KEY, "hex"));
    h.write({ id: 1, method: "getState" });
    h.write({ id: 2, method: "boom" });
    await h.settle();
    expect(h.frames).toEqual([
      { type: "state", state: { origin: "https://example.com" } },
      { type: "ready" },
      { id: 1, ok: true, result: { echoed: "getState" } },
      { id: 2, ok: false, error: "it broke" }
    ]);
  });

  it("refuses anything before a valid init", async () => {
    const h = harness();
    h.write({ type: "init", key: "short" });
    await h.done;
    expect(h.start).not.toHaveBeenCalled();
    expect(h.frames).toEqual([
      { type: "fatal", error: "The first frame must be init." }
    ]);
  });

  it("ignores malformed requests and stops when stdin closes", async () => {
    const h = harness();
    h.write({ type: "init", key: KEY });
    h.input.write("not json\n");
    h.write({ method: "noId" });
    await h.settle();
    h.input.end();
    await h.done;
    expect(h.stop).toHaveBeenCalledOnce();
    expect(h.frames).toHaveLength(2);
  });
});
