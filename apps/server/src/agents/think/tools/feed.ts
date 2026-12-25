import { tool } from "ai";
import { z } from "zod";

export type FeedTopics = {
  /** Both return the topics followed afterwards. */
  followTopic(topic: string): Promise<string[]>;
  unfollowTopic(topic: string): Promise<string[]>;
  /** Returns the guidance it replaced. */
  guideFeed(guidance: string): Promise<string>;
};

const topicInput = z.object({
  topic: z
    .string()
    .describe(
      "A short search phrase, in the user's words and language; or the full https:// address of a website or RSS feed"
    )
});

function following(topics: string[]) {
  return topics.length
    ? `The feed now follows: ${topics.join(", ")}.`
    : "The feed follows nothing yet; it will choose topics itself.";
}

/**
 * The feed chooses its topics itself and has no settings: asking in the chat
 * is how the user steers it.
 */
export function feedTools(feed: FeedTopics) {
  return {
    followTopic: tool({
      description:
        "Follow a topic, website or RSS feed in the user's Feed tab. The feed already chooses topics from what you know of them; this adds one for good. Use it only when the user asks to follow, track or keep up with something; use searchWeb to answer a question about it now.",
      inputSchema: topicInput,
      execute: async ({ topic }) => following(await feed.followTopic(topic))
    }),

    unfollowTopic: tool({
      description:
        "Keep a topic, website or RSS feed out of the user's Feed tab, when the user asks: it is no longer followed, nor chosen again.",
      inputSchema: topicInput,
      execute: async ({ topic }) => following(await feed.unfollowTopic(topic))
    }),

    guideFeed: tool({
      description:
        "Set what kind of stories the user's Feed tab should favour or leave out, when the user asks (e.g. 'more research, no gossip'). Replaces the earlier guidance, which is returned: call again with both when the user meant to add to it.",
      inputSchema: z.object({
        guidance: z.string().describe("All of the guidance, in a sentence")
      }),
      execute: async ({ guidance }) => {
        const before = await feed.guideFeed(guidance);
        return `Saved. It replaced: ${before || "nothing"}.`;
      }
    })
  };
}
