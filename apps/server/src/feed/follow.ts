import {
  cleanFeedRss,
  cleanFeedTopics,
  FEED_TOPIC_LENGTH,
  rssName,
  withoutFeedTopic
} from "@runlet/shared";

import { findRss } from "./rss";
import type { FeedState } from "./state";

/** Topics the user turned down that are remembered. */
const MAX_DROPPED = 50;

type Change = Partial<FeedState>;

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

/** What to save to follow a topic, or the address of a site or RSS feed. */
export async function following(
  { topics, rss, dropped }: FeedState,
  topic: string
): Promise<Change> {
  if (/^https?:\/\//i.test(topic.trim())) {
    return { rss: await checkRss(cleanFeedRss([...rss, topic]), rss) };
  }
  return {
    topics: cleanFeedTopics([...topics, topic]),
    dropped: withoutFeedTopic(dropped, topic)
  };
}

/**
 * What to save to be rid of a topic or RSS feed, and whose stories go with
 * it. A topic that isn't followed is still remembered as turned down.
 */
export function unfollowing(state: FeedState, name: string) {
  const { topics, chosen, rss, dropped } = state;
  const isIt = (label: string) => withoutFeedTopic([label], name).length === 0;
  const feeds = rss.filter((url) => isIt(url) || isIt(rssName(url)));
  if (feeds.length > 0) {
    const change: Change = { rss: rss.filter((url) => !feeds.includes(url)) };
    return { change, labels: feeds.map(rssName) };
  }
  const topic = name.trim().slice(0, FEED_TOPIC_LENGTH);
  const change: Change = {
    topics: withoutFeedTopic(topics, name),
    chosen: withoutFeedTopic(chosen, name),
    dropped: [...withoutFeedTopic(dropped, name), topic].slice(-MAX_DROPPED)
  };
  return { change, labels: [topic, ...topics, ...chosen].filter(isIt) };
}
