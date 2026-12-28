import type { Agent } from "agents";
import type { LanguageModel, UIMessage } from "ai";

import {
  checkFeedRating,
  FEED_GUIDANCE_LENGTH,
  FEED_TOPIC_COUNT,
  feedLabels,
  rssName,
  withoutFeedTopic,
  type FeedStatus,
  type MemoryItem,
  type ServerEvent,
  type Settings
} from "@runlet/shared";

import {
  countWebUse,
  hasSpareSearches,
  webUseRefusal,
  type WebUsageStore
} from "../agents/common/web-usage";
import { log } from "../log/logger";
import { geminiKey } from "../tools/gemini";
import type { Finder } from "./find";
import { following, unfollowing } from "./follow";
import { evenly, gather } from "./gather";
import { FeedItems } from "./items";
import { pickStories, type TopicCandidate } from "./pick";
import { planTopics } from "./plan";
import {
  feedState,
  followed,
  type FeedState,
  type FeedStateStore
} from "./state";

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

/** How long the assistant's own topics last before it thinks again. */
const REPLAN_MS = 24 * HOUR_MS;
/** Most topics it chooses itself; each costs a search on every refresh. */
const MAX_CHOSEN = 6;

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

/** Whether the user asked for something the other state doesn't have. */
function added(before: FeedState, { topics, rss }: FeedState) {
  const old = new Set([...before.topics, ...before.rss]);
  return [...topics, ...rss].some((key) => !old.has(key));
}

/**
 * Explores the news for the user, who sets nothing up: once a day the model
 * chooses topics from what it knows of them; every few hours, at a moment
 * nobody is chatting and with searches to spare, it looks for what is new,
 * picks what suits them, and files it for the Feed tab. See README.md.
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

  private running({ startedAt }: FeedState) {
    return startedAt !== null && Date.now() - startedAt < RUN_TIMEOUT_MS;
  }

  status(): FeedStatus {
    const state = this.state;
    return {
      ...followed(state),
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

  /** Saves a change the user asked for; what is new is searched at once. */
  private async change(patch: Partial<FeedState>) {
    const before = this.state;
    this.set(patch);
    if (added(before, this.state)) await this.start();
    return feedLabels(this.changed());
  }

  /** A topic, or the address of a site or RSS feed. Returns what is followed. */
  async follow(topic: string) {
    return this.change(await following(this.state, topic));
  }

  /** Drops a topic or RSS feed with its stories, not to be chosen again. */
  async unfollow(name: string) {
    const { change, labels } = unfollowing(this.state, name);
    for (const label of labels) this.items.dropTopic(label);
    return this.change(change);
  }

  /** Replaces the guidance; returns the old, so it can be built upon. */
  guide(guidance: string) {
    const before = this.state.guidance;
    this.set({ guidance: guidance.trim().slice(0, FEED_GUIDANCE_LENGTH) });
    this.changed();
    return before;
  }

  /** The Refresh button. */
  async request() {
    const { refreshedAt, problem } = this.state;
    const justNow = Date.now() - (refreshedAt ?? 0) < JUST_NOW_MS && !problem;
    if (!justNow) await this.start();
    return this.changed();
  }

  async seen() {
    const seenId = this.items.newestId();
    const { refreshedAt, seenId: before } = this.state;
    this.set({ viewedAt: Date.now(), seenId });
    // Opening the feed starts it, and resumes it after a pause.
    if (this.planned().length === 0) {
      if (refreshedAt !== null) await this.plan(refreshedAt + INTERVAL_MS);
      else {
        await this.start();
        this.changed();
        return;
      }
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
    let state = this.state;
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
      await this.explore();
      state = this.state;
      const { count, skipped } = await this.refresh(state, asked);
      this.set({ refreshedAt: Date.now(), problem: null, skipped });
      log.info("feed", "Refreshed", {
        topics: followed(state).topics.length,
        rss: state.rss.length,
        added: count
      });
    } catch (error) {
      this.set({ problem: "Couldn't look for new stories. Will try again." });
      // Search engines and models are down now and then; the next run retries.
      log.warn("feed", "Refresh failed", { error: String(error) });
    }
    this.set({ startedAt: null });
    // What the user followed meanwhile wasn't read.
    if (added(state, this.state)) await this.start();
    this.changed();
  }

  /** Chooses the assistant's own topics anew, when they are a day old. */
  private async explore() {
    const { topics, chosen, chosenAt, dropped } = this.state;
    const count = Math.min(MAX_CHOSEN, FEED_TOPIC_COUNT - topics.length);
    if (count <= 0 || Date.now() - chosenAt < REPLAN_MS) return;
    const { store, model, chatTitles } = this.host;
    try {
      const found = await planTopics(
        model(),
        {
          memories: store.memoryItems().map((m) => m.content),
          chatTitles: chatTitles(),
          following: topics,
          current: chosen,
          dropped,
          liked: this.items.titles("like", TASTE_TITLES),
          hidden: this.items.titles("hide", TASTE_TITLES)
        },
        count
      );
      this.set({
        // The user may have turned one down meanwhile.
        chosen: this.state.dropped.reduce(withoutFeedTopic, found),
        // With nothing to go on yet, the next refresh asks again.
        chosenAt: found.length ? Date.now() : 0
      });
    } catch (error) {
      const { topics: rest, rss } = followed(this.state);
      if (rest.length + rss.length === 0) throw error;
      log.warn("feed", "Choosing topics failed; keeping the old ones", {
        error: String(error)
      });
    }
  }

  /** Reads everything followed and files what the model picks. */
  private async refresh(state: FeedState, asked: boolean) {
    const follows = followed(state);
    const items = this.items;
    const { stories, skipped } = await gather(this.finder(asked), follows);
    const fresh = new Map<string, TopicCandidate>();
    for (const story of stories) {
      if (!items.has(story.url)) fresh.set(story.url, story);
    }
    if (fresh.size === 0) return { count: 0, skipped };
    const candidates = evenly([...fresh.values()], MAX_CANDIDATES);
    const picks = await pickStories(this.host.model(), candidates, {
      topics: follows.topics,
      subscriptions: follows.rss.map(rssName),
      guidance: state.guidance,
      language: this.host.store.getSettings().language,
      liked: items.titles("like", TASTE_TITLES),
      hidden: items.titles("hide", TASTE_TITLES),
      shown: items.titles("none", SHOWN_TITLES)
    });
    // A topic may have been dropped while the model was reading.
    const current = feedLabels(followed(this.state));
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
