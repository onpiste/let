import type { FeedFollows } from "@cot/shared";

/** What the feed keeps besides its stories, as one JSON setting. */
export type FeedState = FeedFollows & {
  guidance: string;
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
    sites: [],
    rss: [],
    guidance: "",
    startedAt: null,
    refreshedAt: null,
    problem: null,
    skipped: [],
    viewedAt: 0,
    seenId: 0,
    ...store.getFeedState()
  };
}
