import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import { MockLanguageModelV4 } from "ai/test";
import { vi } from "vitest";

import { DEFAULT_SETTINGS } from "@runlet/shared";

import { Feed, type FeedRun } from "./feed";
import type { Candidate } from "./find";
import type { FeedState } from "./state";

export function story(url: string): Candidate {
  return {
    title: `About ${url}`,
    summary: "Something happened.",
    url,
    source: "Example",
    image: null,
    publishedAt: null
  };
}

/** For tests: a feed on in-memory storage, whose schedules the test fires itself. */
export function setUp() {
  const db = new DatabaseSync(":memory:");
  let state: Partial<FeedState> = {};
  let planned: { id: string; callback: string; at: Date; run: FeedRun }[] = [];
  const world = {
    chatting: false,
    reply: "[]",
    /** What the model chooses to explore. */
    plan: "[]",
    memories: [] as string[]
  };
  const startChat = vi.fn(async () => "chat");
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(prompt).includes("Choose up to")
            ? world.plan
            : world.reply
        }
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 1,
          noCache: 1,
          cacheRead: undefined,
          cacheWrite: undefined
        },
        outputTokens: { total: 1, text: 1, reasoning: undefined }
      },
      warnings: []
    })
  });
  const agent = {
    sql: (strings: TemplateStringsArray, ...values: SQLInputValue[]) =>
      db.prepare(strings.join("?")).all(...values),
    broadcast: vi.fn(),
    getSchedules: () => planned,
    cancelSchedule: async (id: string) => {
      planned = planned.filter((p) => p.id !== id);
    },
    schedule: async (at: Date, callback: string, run: FeedRun) => {
      planned.push({ id: crypto.randomUUID(), callback, at, run });
    }
  };
  const host = {
    env: { FEED_NEWS_URL: "", AI_GATEWAY_ID: "", DAILY_SEARCH_LIMIT: "100" },
    agent,
    store: {
      getFeedState: () => state,
      saveFeedState: (next: FeedState) => {
        state = next;
      },
      getSettings: () => DEFAULT_SETTINGS,
      memoryItems: () => world.memories.map((content) => ({ content })),
      getWebUsage: () => null,
      saveWebUsage: vi.fn()
    },
    model: () => model,
    chatting: () => world.chatting,
    chatTitles: () => [],
    startChat
  };
  // Only the parts of the agent and env the feed uses.
  const feed = new Feed(
    host as unknown as ConstructorParameters<typeof Feed>[0]
  );
  const next = () => {
    if (planned.length !== 1 || !planned[0]) {
      throw new Error(`${planned.length} refreshes planned`);
    }
    return planned[0];
  };
  /** Moves the clock to the planned refresh and runs it. */
  const fire = async () => {
    const { at, run } = next();
    vi.setSystemTime(at);
    await feed.run(run);
  };
  return {
    feed,
    world,
    model,
    next,
    fire,
    startChat,
    plans: () => planned
  };
}
