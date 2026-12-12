import { describe, expect, it } from "vitest";

import { replyTruncated, turnRequestOf } from "./turns";

describe("turn requests", () => {
  it("reads a valid model and drops a bad one", () => {
    expect(
      turnRequestOf({ model: { provider: "openai", model: "gpt-5.5" } })
    ).toEqual({
      model: { provider: "openai", model: "gpt-5.5" },
      continueReply: false
    });
    expect(
      turnRequestOf({
        model: { provider: "nope", model: "x" },
        continueReply: true
      })
    ).toEqual({ model: null, continueReply: true });
    expect(turnRequestOf(undefined)).toEqual({
      model: null,
      continueReply: false
    });
  });

  it("spots a reply cut off at the length limit", () => {
    expect(replyTruncated({ metadata: { truncated: true } })).toBe(true);
    expect(replyTruncated({ metadata: { createdAt: 1 } })).toBe(false);
    expect(replyTruncated({})).toBe(false);
  });
});
