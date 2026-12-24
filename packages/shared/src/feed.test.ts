import { describe, expect, it } from "vitest";

import {
  checkFeedPatch,
  checkFeedRating,
  cleanFeedTopics,
  FEED_GUIDANCE_LENGTH,
  FEED_TOPIC_COUNT,
  FEED_TOPIC_LENGTH,
  withoutFeedTopic
} from "./feed";

describe("feed topics", () => {
  it("trims, and drops blanks and repeats", () => {
    expect(
      cleanFeedTopics([" AI  models ", "", "ai models", "大模型"])
    ).toEqual(["AI models", "大模型"]);
  });

  it("refuses too many, too long and anything but text", () => {
    const many = Array.from(
      { length: FEED_TOPIC_COUNT + 1 },
      (_, i) => `t${i}`
    );
    expect(() => cleanFeedTopics(many)).toThrow("up to");
    expect(() => cleanFeedTopics(["x".repeat(FEED_TOPIC_LENGTH + 1)])).toThrow(
      "up to"
    );
    expect(() => cleanFeedTopics([1])).toThrow("text");
    expect(() => cleanFeedTopics("AI")).toThrow("list");
  });

  it("removes a topic whatever its capitals", () => {
    expect(withoutFeedTopic(["AI", "F1"], " ai ")).toEqual(["F1"]);
  });
});

describe("feed settings from a client", () => {
  it("keeps only the fields that were sent", () => {
    expect(checkFeedPatch({ topics: ["F1"], other: 1 })).toEqual({
      topics: ["F1"]
    });
    expect(checkFeedPatch({ guidance: " no gossip " })).toEqual({
      guidance: "no gossip"
    });
    expect(
      checkFeedPatch({ guidance: "x".repeat(FEED_GUIDANCE_LENGTH + 5) })
        .guidance
    ).toHaveLength(FEED_GUIDANCE_LENGTH);
    expect(() => checkFeedPatch(null)).toThrow("Bad");
  });

  it("knows the ratings", () => {
    expect(checkFeedRating("hide")).toBe("hide");
    expect(() => checkFeedRating("love")).toThrow("Unknown");
  });
});
