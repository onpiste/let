import { PassThrough } from "node:stream";

import { describe, expect, it, vi } from "vitest";

import type { LinkState } from "./state";
import { initExtras, serveStdio, type StdioLink } from "./stdio";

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

describe("initExtras", () => {
  it("accepts a loopback Picot address with a token", () => {
    const picot = { origin: "http://127.0.0.1:57620", token: "abc" };
    expect(initExtras({ type: "init", picot })).toEqual({ picot });
  });

  it("drops anything not on loopback or without a token", () => {
    for (const picot of [
      { origin: "https://evil.example", token: "abc" },
      { origin: "http://127.0.0.1:57620", token: "" },
      { origin: "http://127.0.0.1.evil.example:80", token: "abc" },
      "nope"
    ]) {
      expect(initExtras({ picot })).toEqual({});
    }
    expect(initExtras(null)).toEqual({});
  });
});
