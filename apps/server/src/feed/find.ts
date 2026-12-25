import type { GeminiKey } from "../tools/gemini";
import { searchRss } from "./rss";
import { searchLatest } from "./web";

/** A story a search returned, before the model picks. */
export type Candidate = {
  title: string;
  summary: string;
  url: string;
  source: string;
  image: string | null;
  publishedAt: string | null;
};

/** What a refresh searches with. */
export type Finder = {
  env: Env;
  /** The Gemini key while there is one that may be used, asked every time. */
  key: () => GeminiKey | null;
  /** Counts a Gemini search Google accepted. */
  count: (key: GeminiKey) => void;
};

/**
 * Recent stories about one topic: Gemini's grounded search, which covers
 * the whole web, or the news RSS search when that isn't available, fails or
 * finds nothing. Throws only when no source could be asked.
 */
export async function findStories(
  { env, key, count }: Finder,
  topic: string
): Promise<Candidate[]> {
  const gemini = key();
  let failure: unknown = null;
  if (gemini) {
    try {
      const found = await searchLatest(env, gemini, topic);
      count(gemini);
      if (found.length || !env.FEED_NEWS_URL) return found;
    } catch (error) {
      failure = error;
    }
  }
  if (env.FEED_NEWS_URL) return searchRss(env.FEED_NEWS_URL, topic);
  throw failure instanceof Error
    ? failure
    : new Error("No search is available for the feed right now.");
}
