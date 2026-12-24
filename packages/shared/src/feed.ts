/**
 * The feed: a stream of recent stories about the topics the user follows,
 * found and picked by the assistant while nobody is chatting. Its own tab
 * beside the chat on the web and iOS.
 */

/** The web path of the feed tab. */
export const FEED_PATH = "/feed";

/** Most topics one account follows; each costs a search on every refresh. */
export const FEED_TOPIC_COUNT = 10;
export const FEED_TOPIC_LENGTH = 60;
export const FEED_GUIDANCE_LENGTH = 500;
export const FEED_PAGE_SIZE = 20;

export type FeedItem = {
  id: number;
  /** The followed topic it was found for. */
  topic: string;
  title: string;
  summary: string;
  /** Always a link a search returned, never one the model wrote. */
  url: string;
  source: string;
  /** Null when the search gave none; clients try the link's preview. */
  image: string | null;
  /** ISO timestamps; many web results don't say when they were published. */
  publishedAt: string | null;
  foundAt: string;
  /** "More like this" was pressed. */
  liked: boolean;
};

/** Newest finds first; `next` is the cursor of the page after, if any. */
export type FeedPage = { items: FeedItem[]; next: number | null };

export type FeedStatus = {
  topics: string[];
  /** The user's own words on what to look for or leave out. */
  guidance: string;
  refreshing: boolean;
  /** ISO timestamp of the last refresh that worked. */
  refreshedAt: string | null;
  /** Why the last refresh failed; null when it worked. */
  problem: string | null;
  /** Stories found since the feed was last opened, for the tab's dot. */
  unseen: number;
};

/** What the feed's settings may change; omitted fields stay. */
export type FeedPatch = { topics?: string[]; guidance?: string };

const RATINGS = ["like", "none", "hide"] as const;
/** "More like this", taking that back, and "Not interested". */
export type FeedRating = (typeof RATINGS)[number];

function sameTopic(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

/** Topics trimmed and without repeats; throws when there are too many. */
export function cleanFeedTopics(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("Topics must be a list.");
  const topics: string[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== "string") throw new Error("A topic must be text.");
    const topic = entry.replace(/\s+/g, " ").trim();
    if (!topic || topics.some((t) => sameTopic(t, topic))) continue;
    if (topic.length > FEED_TOPIC_LENGTH) {
      throw new Error(`A topic can have up to ${FEED_TOPIC_LENGTH} letters.`);
    }
    topics.push(topic);
  }
  if (topics.length > FEED_TOPIC_COUNT) {
    throw new Error(`You can follow up to ${FEED_TOPIC_COUNT} topics.`);
  }
  return topics;
}

/** `topics` without `topic`, whatever its capitals. */
export function withoutFeedTopic(topics: string[], topic: string) {
  return topics.filter((t) => !sameTopic(t, topic.trim()));
}

/** A feed settings change from a client. */
export function checkFeedPatch(value: unknown): FeedPatch {
  if (typeof value !== "object" || value === null) {
    throw new Error("Bad feed settings.");
  }
  // Untrusted shape: each field is checked below.
  const { topics, guidance } = value as Record<string, unknown>;
  const patch: FeedPatch = {};
  if (topics !== undefined) patch.topics = cleanFeedTopics(topics);
  if (guidance !== undefined) {
    if (typeof guidance !== "string") {
      throw new Error("Guidance must be text.");
    }
    patch.guidance = guidance.trim().slice(0, FEED_GUIDANCE_LENGTH);
  }
  return patch;
}

export function checkFeedRating(value: unknown): FeedRating {
  const rating = RATINGS.find((r) => r === value);
  if (!rating) throw new Error("Unknown rating.");
  return rating;
}
