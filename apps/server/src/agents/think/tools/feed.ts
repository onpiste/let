import { tool } from "ai";
import { z } from "zod";

export type FeedTopics = {
  /** Both return the topics followed afterwards. */
  followTopic(topic: string): Promise<string[]>;
  unfollowTopic(topic: string): Promise<string[]>;
};

const topicInput = z.object({
  topic: z
    .string()
    .describe("A short search phrase, in the user's words and language")
});

function following(topics: string[]) {
  return topics.length
    ? `The feed now follows: ${topics.join(", ")}.`
    : "The feed follows nothing now.";
}

/** Lets the user steer their Feed tab by asking in the chat. */
export function feedTools(feed: FeedTopics) {
  return {
    followTopic: tool({
      description:
        "Follow a topic in the user's Feed tab, which regularly collects its latest news. Use it only when the user asks to follow, track or keep up with something; use searchWeb to answer a question about it now.",
      inputSchema: topicInput,
      execute: async ({ topic }) => following(await feed.followTopic(topic))
    }),

    unfollowTopic: tool({
      description:
        "Stop following a topic in the user's Feed tab, when the user asks.",
      inputSchema: topicInput,
      execute: async ({ topic }) => following(await feed.unfollowTopic(topic))
    })
  };
}
