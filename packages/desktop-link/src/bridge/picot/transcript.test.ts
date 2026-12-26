import { describe, expect, it } from "vitest";

import { formatTranscript, lastReply } from "./transcript";

const messages = [
  { role: "user", content: "Fix the failing test" },
  {
    role: "assistant",
    content: [
      { type: "thinking", thinking: "secret plan" },
      { type: "text", text: "Looking at the tests." },
      {
        type: "toolCall",
        id: "1",
        name: "bash",
        arguments: { command: "bun test" }
      }
    ],
    stopReason: "toolUse"
  },
  { role: "toolResult", toolName: "bash", content: [], isError: true },
  {
    role: "assistant",
    content: [{ type: "text", text: "Fixed: off-by-one." }]
  },
  { role: "assistant", content: [], stopReason: "aborted" },
  null,
  { role: "bashExecution", command: "ls" }
];

describe("formatTranscript", () => {
  it("keeps what was said and which tools ran, not thinking", () => {
    expect(formatTranscript(messages)).toBe(
      [
        "User: Fix the failing test",
        "Agent: Looking at the tests.",
        '  → bash {"command":"bun test"}',
        "  ✗ bash failed",
        "Agent: Fixed: off-by-one.",
        "  (aborted)"
      ].join("\n")
    );
  });

  it("clips long text", () => {
    const long = formatTranscript([
      { role: "user", content: "x".repeat(5000) }
    ]);
    expect(long.length).toBeLessThan(2100);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("lastReply", () => {
  it("finds the latest text the agent said", () => {
    expect(lastReply(messages)).toBe("Fixed: off-by-one.");
    expect(lastReply([{ role: "user", content: "hi" }])).toBeNull();
  });
});
