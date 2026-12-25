import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findStories } from "./find";
import { setUp, story } from "./test-feed";

// These reach `cloudflare:workers`, which only exists in workerd.
vi.mock("../log/logger", () => ({ log: { warn: vi.fn(), info: vi.fn() } }));
vi.mock("./find", () => ({ findStories: vi.fn() }));
vi.mock("./rss", () => ({ readRss: vi.fn(), findRss: vi.fn() }));

const HOUR = 60 * 60 * 1000;
const START = Date.parse("2026-12-24T08:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  vi.mocked(findStories).mockReset();
  vi.mocked(findStories).mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe("exploring by itself", () => {
  const searched = () =>
    vi.mocked(findStories).mock.calls.map(([, topic]) => topic);

  it("starts when the feed is opened, on topics it chose", async () => {
    const { feed, world, fire } = setUp();
    world.memories = ["Builds iOS apps"];
    world.plan = `["Swift", "swift", "Rust on mobile"]`;
    vi.mocked(findStories).mockResolvedValueOnce([story("https://a.example/")]);
    world.reply = `[{"n":1}]`;
    await feed.seen();
    expect(feed.status().refreshing).toBe(true);
    await fire();
    expect(searched()).toEqual(["Swift", "Rust on mobile"]);
    expect(feed.page(null).items).toMatchObject([{ topic: "Swift" }]);
  });

  it("chooses anew after a day, and keeps the old stories", async () => {
    const { feed, world, fire } = setUp();
    world.memories = ["Builds iOS apps"];
    world.plan = `["Swift"]`;
    vi.mocked(findStories).mockResolvedValueOnce([story("https://a.example/")]);
    world.reply = `[{"n":1}]`;
    await feed.seen();
    await fire();
    world.plan = `["Kotlin"]`;
    await fire();
    expect(feed.status().topics).toEqual(["Swift"]);
    vi.setSystemTime(Date.now() + 24 * HOUR);
    await feed.request();
    await fire();
    expect(feed.status().topics).toEqual(["Kotlin"]);
    expect(feed.page(null).items).toHaveLength(1);
  });

  it("doesn't choose again what the user turned down", async () => {
    const { feed, world, fire } = setUp();
    world.memories = ["Builds iOS apps"];
    world.plan = `["Swift", "Crypto"]`;
    await feed.seen();
    await fire();
    expect(await feed.unfollow("crypto")).toEqual(["Swift"]);
    vi.setSystemTime(Date.now() + 25 * HOUR);
    await feed.request();
    await fire();
    expect(feed.status().topics).toEqual(["Swift"]);
  });

  it("keeps its topics when choosing fails", async () => {
    const { feed, world, fire } = setUp();
    world.memories = ["Builds iOS apps"];
    world.plan = `["Swift"]`;
    await feed.seen();
    await fire();
    world.plan = "I can't.";
    vi.setSystemTime(Date.now() + 25 * HOUR);
    await feed.request();
    await fire();
    expect(feed.status()).toMatchObject({ topics: ["Swift"], problem: null });
  });
});
