import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";

import { recentMessages } from "./recent-messages";

/** Turns of 20 tokens: 10 asked, 10 answered. */
const turns = (count: number): ModelMessage[] =>
  Array.from({ length: count }, (_, i): ModelMessage[] => [
    { role: "user", content: `${i}`.padEnd(40, "q") },
    { role: "assistant", content: `${i}`.padEnd(40, "a") }
  ]).flat();

describe("recentMessages", () => {
  it("leaves a conversation that fits alone", () => {
    const messages = turns(5);
    expect(recentMessages(messages, 100, 40)).toBe(messages);
  });

  it("keeps the newest messages, from a user message on", () => {
    const messages = turns(6);
    expect(recentMessages(messages, 100, 40)).toEqual(messages.slice(4));
  });

  it("keeps its start while the conversation grows, until the next step", () => {
    const start = (count: number) =>
      recentMessages(turns(count), 100, 40)[0]?.content;
    expect(start(7)).toBe(start(6));
    expect(start(8)).not.toBe(start(7));
  });

  it("keeps the last question however long it is", () => {
    const last: ModelMessage = { role: "user", content: "长".repeat(500) };
    expect(recentMessages([...turns(3), last], 100, 40)).toEqual([last]);
  });

  it("counts an image as one, not by its data", () => {
    const image: ModelMessage = {
      role: "user",
      content: [{ type: "image", image: "x".repeat(1_000_000) }]
    };
    const messages = [image, ...turns(1)];
    expect(recentMessages(messages, 2000, 100)).toBe(messages);
  });
});
