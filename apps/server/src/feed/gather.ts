import { rssName, type FeedFollows } from "@runlet/shared";

import { log } from "../log/logger";
import { findStories, type Candidate, type Finder } from "./find";
import type { TopicCandidate } from "./pick";
import { readRss } from "./rss";

export type Gathered = {
  stories: TopicCandidate[];
  /** RSS feeds that couldn't be read and why, for the user. */
  skipped: string[];
};

/**
 * Everything the followed topics and RSS feeds have to offer. Throws when
 * none of them could be read.
 */
export async function gather(
  finder: Finder,
  { topics, rss }: FeedFollows
): Promise<Gathered> {
  const [searched, subscribed] = await Promise.all([
    Promise.allSettled(topics.map((topic) => findStories(finder, topic))),
    Promise.allSettled(rss.map((url) => readRss(url)))
  ]);
  const stories: TopicCandidate[] = [];
  const skipped: string[] = [];
  const failures: unknown[] = [];
  const file = (topic: string, found: Candidate[]) => {
    for (const story of found) stories.push(Object.assign(story, { topic }));
  };
  for (const [i, result] of searched.entries()) {
    if (result.status === "fulfilled") file(topics[i] ?? "", result.value);
    else failures.push(result.reason);
  }
  for (const [i, result] of subscribed.entries()) {
    const name = rssName(rss[i] ?? "");
    if (result.status === "fulfilled") file(name, result.value);
    else {
      const reason: unknown = result.reason;
      failures.push(reason);
      const why = reason instanceof Error ? reason.message : String(reason);
      skipped.push(`${name}: ${why.slice(0, 200)}`);
    }
  }
  if (failures.length > 0 && failures.length === topics.length + rss.length) {
    throw failures[0];
  }
  if (failures.length) {
    log.warn("feed", "Some topics or RSS feeds weren't read", {
      failed: failures.length,
      error: String(failures[0])
    });
  }
  return { stories, skipped };
}

/** At most `max` of them, taking one per topic or place in turn. */
export function evenly(stories: TopicCandidate[], max: number) {
  if (stories.length <= max) return stories;
  const lanes = new Map<string, TopicCandidate[]>();
  for (const story of stories) {
    const lane = lanes.get(story.topic);
    if (lane) lane.push(story);
    else lanes.set(story.topic, [story]);
  }
  const chosen: TopicCandidate[] = [];
  for (let row = 0; chosen.length < max; row++) {
    for (const lane of lanes.values()) {
      const story = lane[row];
      if (story && chosen.length < max) chosen.push(story);
    }
  }
  return chosen;
}
