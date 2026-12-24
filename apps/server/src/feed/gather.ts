import {
  FEED_SITES,
  rssName,
  type FeedFollows,
  type FeedSite
} from "@cot/shared";

import { linkConnected } from "../browser-link/connected";
import { log } from "../log/logger";
import { findStories, type Finder } from "./find";
import type { TopicCandidate } from "./pick";
import { readPosts, type FeedBrowser } from "./posts";
import { readRss } from "./rss";

/**
 * Topics searched on each site per refresh. Every one is a page load in the
 * user's own account, so they take turns rather than all going at once.
 */
const SITE_TOPICS = 3;
const TURN_MS = 6 * 60 * 60 * 1000;

const OFFLINE = "open Chrome with the Cot extension signed in";

export type Gathered = {
  stories: TopicCandidate[];
  /** What couldn't be read and why, for the user. */
  skipped: string[];
};

function reason(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("Unknown browser operation")) {
    return "update the Cot extension";
  }
  return message.includes("isn't connected") ? OFFLINE : message.slice(0, 200);
}

/** The next few topics in turn, a different few each refresh. */
export function topicsInTurn(topics: string[], now: number) {
  if (topics.length <= SITE_TOPICS) return topics;
  const start = Math.floor(now / TURN_MS) * SITE_TOPICS;
  return Array.from(
    { length: SITE_TOPICS },
    (_, i) => topics[(start + i) % topics.length]
  ).filter((topic) => topic !== undefined);
}

/** One page after another, as a person would; a failure ends the site. */
async function readSite(
  browser: FeedBrowser,
  site: FeedSite,
  topics: string[]
): Promise<Gathered> {
  const name = FEED_SITES[site];
  const stories: TopicCandidate[] = [];
  const read = async (query: string | null) => {
    const posts = await readPosts(browser, site, query);
    for (const post of posts) {
      stories.push(Object.assign(post, { topic: query ?? name }));
    }
  };
  try {
    await read(null);
    for (const topic of topicsInTurn(topics, Date.now())) {
      // oxlint-disable-next-line no-await-in-loop -- one tab at a time
      await read(topic);
    }
  } catch (error) {
    log.warn("feed", "Reading a site failed", { site, error: String(error) });
    return { stories, skipped: [`${name}: ${reason(error)}`] };
  }
  return { stories, skipped: [] };
}

async function readSites(
  browser: FeedBrowser,
  { sites, topics }: FeedFollows
): Promise<Gathered> {
  if (sites.length === 0) return { stories: [], skipped: [] };
  if (!(await linkConnected(browser, "feed"))) {
    const names = sites.map((site) => FEED_SITES[site]).join(", ");
    return { stories: [], skipped: [`${names}: ${OFFLINE}`] };
  }
  const all: Gathered = { stories: [], skipped: [] };
  for (const site of sites) {
    // oxlint-disable-next-line no-await-in-loop -- one tab at a time
    const { stories, skipped } = await readSite(browser, site, topics);
    all.stories.push(...stories);
    all.skipped.push(...skipped);
  }
  return all;
}

/**
 * Everything the followed topics, RSS feeds and sites have to offer. Throws
 * when there is nothing because every search and RSS feed failed.
 */
export async function gather(
  finder: Finder,
  browser: FeedBrowser,
  follows: FeedFollows
): Promise<Gathered> {
  const { topics, rss } = follows;
  const [searched, subscribed, sites] = await Promise.all([
    Promise.allSettled(topics.map((topic) => findStories(finder, topic))),
    Promise.allSettled(rss.map((url) => readRss(url))),
    readSites(browser, follows)
  ]);
  const { stories, skipped } = sites;
  const failures: unknown[] = [];
  const file = (label: string, result: (typeof searched)[number]) => {
    if (result.status === "rejected") failures.push(result.reason);
    else {
      for (const story of result.value) {
        stories.push(Object.assign(story, { topic: label }));
      }
    }
    return result.status === "fulfilled";
  };
  for (const [i, result] of searched.entries()) file(topics[i] ?? "", result);
  for (const [i, result] of subscribed.entries()) {
    const name = rssName(rss[i] ?? "");
    if (!file(name, result) && result.status === "rejected") {
      skipped.push(`${name}: ${reason(result.reason)}`);
    }
  }
  const asked = topics.length + rss.length;
  if (asked > 0 && failures.length === asked && stories.length === 0) {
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
