import type { Agent } from "agents";
import type { LanguageModel, UIMessage } from "ai";

import {
  checkFeedPatch,
  checkFeedRating,
  cleanFeedTopics,
  feedLabels,
  withoutFeedTopic,
  type FeedStatus,
  type MemoryItem,
  type ServerEvent,
  type Settings
} from "@cot/shared";

import {
  countWebUse,
  hasSpareSearches,
  webUseRefusal,
  type WebUsageStore
} from "../agents/common/web-usage";
import { log } from "../log/logger";
import { geminiKey } from "../tools/gemini";
import type { Finder } from "./find";
import { evenly, gather } from "./gather";
import { FeedItems } from "./items";
import { pickStories, type TopicCandidate } from "./pick";
import { stableUrl, type FeedBrowser } from "./posts";
import { findRss } from "./rss";
import { feedState, type FeedState, type FeedStateStore } from "./state";
import { suggestTopics } from "./suggest";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const INTERVAL_MS = 6 * HOUR_MS;
/** No message for this long counts as a quiet moment. */
const QUIET_MS = 10 * MINUTE_MS;
/** How often a refresh that is due looks for one, and for how long. */
const RETRY_MS = 15 * MINUTE_MS;
const MAX_WAIT_MS = 3 * HOUR_MS;
/** Nobody has opened the feed for this long: stop paying for it. */
const UNREAD_MS = 7 * 24 * HOUR_MS;
/** A refresh still marked as running after this long was cut off. */
const RUN_TIMEOUT_MS = 5 * MINUTE_MS;
/** Asking again this soon finds nothing new. */
const JUST_NOW_MS = MINUTE_MS;

/** What the picking model reads at most, so many sources still fit. */
const MAX_CANDIDATES = 120;
/** Titles the picking model sees, of each kind. */
const TASTE_TITLES = 20;
const SHOWN_TITLES = 60;

/** `asked`: the user is waiting for it. `dueAt`: when it was planned for. */
export type FeedRun = { asked: boolean; dueAt: number };

/** The assistant, as far as the feed needs it. */
type FeedAgent = Agent<Env> & {
  /** The schedule callback; calls `run`. */
  runFeed(run: FeedRun): Promise<void>;
};

type FeedHost = {
  env: Env;
  agent: FeedAgent;
  store: FeedStateStore &
    WebUsageStore & { getSettings(): Settings; memoryItems(): MemoryItem[] };
  model: () => LanguageModel;
  /** The user's own browser, for sites that need them signed in. */
  browser: () => FeedBrowser;
  /** Whether a chat is answering or was written in this recently. */
  chatting: (quietMs: number) => boolean;
  chatTitles: () => string[];
  /** Starts a new chat with the message; returns its id. */
  startChat: (message: UIMessage) => Promise<string>;
};

function checkId(id: unknown): number {
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) {
    throw new Error("Unknown story.");
  }
  return id;
}

/** What one state follows that the other doesn't; labels can be shared. */
function added(before: FeedState, { topics, sites, rss }: FeedState) {
  const old = new Set([...before.topics, ...before.sites, ...before.rss]);
  return [...topics, ...sites, ...rss].some((key) => !old.has(key));
}

/** New addresses checked, and swapped for the feed a web page names. */
async function checkRss(rss: string[], known: string[]) {
  const found = await Promise.all(
    rss.map(async (address) => {
      if (known.includes(address)) return address;
      try {
        return await findRss(address);
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new Error(`Couldn't add ${address}: ${why}.`, { cause: error });
      }
    })
  );
  return [...new Set(found)];
}

/**
 * Follows topics, sites and RSS feeds for the user: every few hours, at a moment nobody is
 * chatting and with searches to spare, it looks for what is new, has the
 * model pick what suits them, and files it for the Feed tab. See README.md.
 */
export class Feed {
  constructor(private readonly host: FeedHost) {}

  private get items() {
    return new FeedItems(this.host.agent);
  }

  private get state() {
    return feedState(this.host.store);
  }

  /** Reads the state anew: a refresh waits on the network between changes. */
  private set(change: Partial<FeedState>) {
    this.host.store.saveFeedState({ ...this.state, ...change });
  }

  private get following() {
    return feedLabels(this.state).length > 0;
  }

  private running({ startedAt }: FeedState) {
    return startedAt !== null && Date.now() - startedAt < RUN_TIMEOUT_MS;
  }

  status(): FeedStatus {
    const state = this.state;
    return {
      topics: state.topics,
      sites: state.sites,
      rss: state.rss,
      guidance: state.guidance,
      refreshing: this.running(state),
      refreshedAt: state.refreshedAt
        ? new Date(state.refreshedAt).toISOString()
        : null,
      problem: state.problem,
      skipped: state.skipped,
      unseen: this.items.countAfter(state.seenId)
    };
  }

  /** Tells open clients, and returns what it told them. */
  private changed() {
    const status = this.status();
    const event: ServerEvent = { type: "feed", status };
    this.host.agent.broadcast(JSON.stringify(event));
    return status;
  }

  // ── What the user does ──────────────────────────────────────────────

  page(cursor: unknown) {
    return this.items.page(cursor === null ? null : checkId(cursor));
  }

  async update(value: unknown) {
    const patch = checkFeedPatch(value);
    if (patch.rss) patch.rss = await checkRss(patch.rss, this.state.rss);
    const before = this.state;
    this.set(patch);
    const labels = feedLabels(this.state);
    this.items.keepTopics(labels);
    if (labels.length === 0) await this.cancel();
    else if (added(before, this.state)) await this.start();
    return this.changed();
  }

  async follow(topic: string) {
    const topics = cleanFeedTopics([...this.state.topics, topic]);
    return (await this.update({ topics })).topics;
  }

  async unfollow(topic: string) {
    const topics = withoutFeedTopic(this.state.topics, topic);
    if (topics.length === this.state.topics.length) {
      throw new Error(
        `The feed doesn't follow "${topic}". It follows: ${topics.join(", ") || "nothing"}.`
      );
    }
    return (await this.update({ topics })).topics;
  }

  /** The Refresh button. */
  async request() {
    const { refreshedAt, problem } = this.state;
    const justNow = Date.now() - (refreshedAt ?? 0) < JUST_NOW_MS && !problem;
    if (this.following && !justNow) await this.start();
    return this.changed();
  }

  async seen() {
    const seenId = this.items.newestId();
    const { refreshedAt, seenId: before } = this.state;
    this.set({ viewedAt: Date.now(), seenId });
    // Refreshes stop while nobody reads the feed; opening it resumes them.
    if (this.following && this.planned().length === 0) {
      await this.plan((refreshedAt ?? 0) + INTERVAL_MS);
    }
    if (seenId !== before) this.changed();
  }

  rate(id: unknown, rating: unknown) {
    this.items.rate(checkId(id), checkFeedRating(rating));
  }

  /**
   * Names the story by its link alone: its title and summary come from other
   * people's pages, and a user message is where the model would take them as
   * the user's words (integrations/email/mailbox.ts does the same).
   */
  async ask(id: unknown) {
    const url = this.items.url(checkId(id));
    if (!url) throw new Error("That story is no longer in the feed.");
    return this.host.startChat({
      id: crypto.randomUUID(),
      role: "user",
      parts: [
        {
          type: "text",
          text: `Tell me more about this story from my feed: ${url}`
        }
      ],
      metadata: { createdAt: Date.now() }
    });
  }

  async suggest() {
    const { store, model, chatTitles } = this.host;
    return suggestTopics(model(), {
      memories: store.memoryItems().map((m) => m.content),
      chatTitles: chatTitles(),
      following: this.state.topics
    });
  }

  // ── Refreshing ──────────────────────────────────────────────────────

  private planned() {
    return this.host.agent
      .getSchedules()
      .filter((s) => s.callback === "runFeed");
  }

  private async cancel() {
    await Promise.all(
      this.planned().map((s) => this.host.agent.cancelSchedule(s.id))
    );
  }

  /** One refresh is planned at a time; a new plan replaces the old. */
  private async plan(at: number, run: Partial<FeedRun> = {}) {
    await this.cancel();
    const soonest = Date.now() + 1000;
    const payload: FeedRun = { asked: false, dueAt: at, ...run };
    await this.host.agent.schedule(
      new Date(Math.max(at, soonest)),
      "runFeed",
      payload
    );
  }

  /** Refreshes in the background, at once: the caller doesn't wait for it. */
  private async start() {
    // One under way sees the change when it ends (run).
    if (this.running(this.state)) return;
    this.set({ startedAt: Date.now() });
    await this.plan(Date.now(), { asked: true });
  }

  async run({ asked, dueAt }: FeedRun) {
    const now = Date.now();
    const state = this.state;
    if (!this.following) {
      this.set({ startedAt: null });
      return;
    }
    if (!asked) {
      // Opening the feed plans the next one (seen).
      if (now - state.viewedAt > UNREAD_MS) return;
      if (this.host.chatting(QUIET_MS) && now - dueAt < MAX_WAIT_MS) {
        await this.plan(now + RETRY_MS, { dueAt });
        return;
      }
    }
    // Planned first, so a refresh that is cut off doesn't end the feed.
    await this.plan(now + INTERVAL_MS);
    this.set({ startedAt: now });
    this.changed();
    try {
      const { count, skipped } = await this.refresh(state, asked);
      this.set({ refreshedAt: Date.now(), problem: null, skipped });
      log.info("feed", "Refreshed", {
        topics: state.topics.length,
        sites: state.sites.length,
        rss: state.rss.length,
        added: count
      });
    } catch (error) {
      this.set({ problem: "Couldn't look for new stories. Will try again." });
      // Search engines and models are down now and then; the next run retries.
      log.warn("feed", "Refresh failed", { error: String(error) });
    }
    this.set({ startedAt: null });
    // What was followed meanwhile wasn't read.
    if (added(state, this.state)) await this.start();
    this.changed();
  }

  /** Reads everything followed and files what the model picks. */
  private async refresh(state: FeedState, asked: boolean) {
    const items = this.items;
    const { stories, skipped } = await gather(
      this.finder(asked),
      this.host.browser(),
      state
    );
    const fresh = new Map<string, TopicCandidate>();
    for (const story of stories) {
      if (!items.has(story.url)) fresh.set(stableUrl(story.url), story);
    }
    if (fresh.size === 0) return { count: 0, skipped };
    const candidates = evenly([...fresh.values()], MAX_CANDIDATES);
    const picks = await pickStories(this.host.model(), candidates, {
      topics: state.topics,
      subscriptions: feedLabels({ ...state, topics: [] }),
      guidance: state.guidance,
      language: this.host.store.getSettings().language,
      liked: items.titles("like", TASTE_TITLES),
      hidden: items.titles("hide", TASTE_TITLES),
      shown: items.titles("none", SHOWN_TITLES)
    });
    // A topic may have been dropped while the model was reading.
    const current = feedLabels(this.state);
    const wanted = picks.filter((p) => current.includes(p.topic));
    items.add(wanted);
    return { count: wanted.length, skipped };
  }

  /** Unasked, the feed only uses searches the user is unlikely to miss. */
  private finder(asked: boolean): Finder {
    const { env, store } = this.host;
    const key = geminiKey(env, store.getSettings().apiKeys.google);
    const allowed = () =>
      asked
        ? webUseRefusal(env, store, "search") === null
        : hasSpareSearches(env, store);
    return {
      env,
      key: () => (key && (key.ownKey || allowed()) ? key : null),
      count: ({ ownKey }) => {
        if (!ownKey) countWebUse(store, "search");
      }
    };
  }
}
