import {
  FEED_TOPIC_COUNT,
  withoutFeedTopic,
  type FeedFollows
} from "@runlet/shared";

/**
 * What the feed keeps besides its stories, as one JSON setting. `topics` and
 * `rss` are what the user asked for in a chat.
 */
export type FeedState = FeedFollows & {
  guidance: string;
  /** Topics the assistant chose itself, and when (epoch ms). */
  chosen: string[];
  chosenAt: number;
  /** Topics the user turned down, not to be chosen again. */
  dropped: string[];
  /** When the refresh under way began (epoch ms); null when there is none. */
  startedAt: number | null;
  refreshedAt: number | null;
  problem: string | null;
  /** What the last refresh couldn't read, and why. */
  skipped: string[];
  /** When the user last had the feed open. */
  viewedAt: number;
  /** The newest story they had seen then. */
  seenId: number;
};

export type FeedStateStore = {
  getFeedState(): Partial<FeedState>;
  saveFeedState(state: FeedState): void;
};

export function feedState(store: FeedStateStore): FeedState {
  return {
    topics: [],
    rss: [],
    guidance: "",
    chosen: [],
    chosenAt: 0,
    dropped: [],
    startedAt: null,
    refreshedAt: null,
    problem: null,
    skipped: [],
    viewedAt: 0,
    seenId: 0,
    ...store.getFeedState()
  };
}

/** All that is searched and read: the user's own first, then the chosen. */
export function followed({ topics, chosen, rss }: FeedState): FeedFollows {
  const own = topics.reduce(withoutFeedTopic, chosen);
  return { topics: [...topics, ...own].slice(0, FEED_TOPIC_COUNT), rss };
}
