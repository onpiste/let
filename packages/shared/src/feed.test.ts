import { describe, expect, it } from "vitest";

import {
  checkFeedPatch,
  checkFeedRating,
  cleanFeedRss,
  cleanFeedTopics,
  FEED_GUIDANCE_LENGTH,
  FEED_RSS_COUNT,
  FEED_TOPIC_COUNT,
  FEED_TOPIC_LENGTH,
  feedLabels,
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

describe("feed subscriptions", () => {
  it("completes addresses and drops repeats", () => {
    expect(
      cleanFeedRss([" sspai.com/feed ", "https://sspai.com/feed", ""])
    ).toEqual(["https://sspai.com/feed"]);
  });

  it("refuses what isn't a web address, and too many", () => {
    expect(() => cleanFeedRss(["javascript://x"])).toThrow("web address");
    expect(() => cleanFeedRss(["not an address"])).toThrow("web address");
    const many = Array.from(
      { length: FEED_RSS_COUNT + 1 },
      (_, i) => `https://a.example/${i}`
    );
    expect(() => cleanFeedRss(many)).toThrow("up to");
  });

  it("only knows its own sites", () => {
    expect(checkFeedPatch({ sites: ["x", "x"] })).toEqual({ sites: ["x"] });
    expect(() => checkFeedPatch({ sites: ["toString"] })).toThrow("Unknown");
  });

  it("names everything followed", () => {
    expect(
      feedLabels({
        topics: ["AI"],
        sites: ["x"],
        rss: ["https://www.a.example/feed/?n=1"]
      })
    ).toEqual(["AI", "X", "a.example/feed"]);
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
