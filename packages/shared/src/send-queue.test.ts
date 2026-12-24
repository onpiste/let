import { describe, expect, it } from "vitest";

import { pageAskMetadata } from "./page-ask";
import { takeBatch, withoutWithdrawn } from "./send-queue";

const plain = (id: string) => ({ id });
const ask = (id: string) => ({ id, metadata: pageAskMetadata([]) });

function ids(queue: { id: string; metadata?: Record<string, unknown> }[]) {
  const { batch, rest } = takeBatch(queue);
  return [batch.map((m) => m.id), rest.map((m) => m.id)];
}

describe("takeBatch", () => {
  it("sends everything waiting at once", () => {
    expect(ids([plain("a"), plain("b"), plain("c")])).toEqual([
      ["a", "b", "c"],
      []
    ]);
  });

  it("gives a page question a turn of its own", () => {
    expect(ids([plain("a"), ask("b"), plain("c")])).toEqual([
      ["a"],
      ["b", "c"]
    ]);
    expect(ids([ask("b"), plain("c")])).toEqual([["b"], ["c"]]);
    expect(ids([ask("a"), ask("b")])).toEqual([["a"], ["b"]]);
  });

  it("has nothing to send from an empty queue", () => {
    expect(ids([])).toEqual([[], []]);
  });
});

describe("withoutWithdrawn", () => {
  const user = { role: "user", parts: [{ type: "text", text: "hi" }] };
  const reply = (...parts: { type: string; text?: string }[]) => ({
    role: "assistant",
    parts
  });

  it("drops a last reply that is empty or only reasoned", () => {
    expect(withoutWithdrawn([user, reply()])).toEqual([user]);
    expect(
      withoutWithdrawn([
        user,
        reply({ type: "step-start" }, { type: "reasoning", text: "Hmm" })
      ])
    ).toEqual([user]);
  });

  it("keeps a reply with text or a tool call, and the user's message", () => {
    for (const kept of [
      reply({ type: "text", text: "Hi" }),
      reply({ type: "tool-runCode" }),
      reply({ type: "dynamic-tool" })
    ]) {
      expect(withoutWithdrawn([user, kept])).toEqual([user, kept]);
    }
    expect(withoutWithdrawn([user])).toEqual([user]);
  });
});
