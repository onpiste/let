/**
 * How the assistant presents itself: the look and tone the user picks in
 * settings, next to its name. Pure, so every client can import it.
 */

export type ReplyStyle = "balanced" | "concise" | "friendly" | "professional";

/** The tones on offer, in picker order, with the line each adds to the persona. */
export const REPLY_STYLES: Record<
  ReplyStyle,
  { label: string; hint: string; prompt: string }
> = {
  balanced: {
    label: "Balanced",
    hint: "Warm and clear, as long as the question needs.",
    prompt: ""
  },
  concise: {
    label: "Concise",
    hint: "Short answers first; details only when asked.",
    prompt:
      "Keep replies short: lead with the answer in a sentence or two, skip preamble and recaps, and offer more detail rather than giving it unasked."
  },
  friendly: {
    label: "Friendly",
    hint: "Chatty and encouraging, like texting a friend.",
    prompt:
      "Be casual and upbeat, like texting a close friend: plain words, a little humour where it fits, and encouragement when they are working on something."
  },
  professional: {
    label: "Professional",
    hint: "Precise and neutral, ready to forward.",
    prompt:
      "Write in a precise, neutral, professional tone, as if the reply might be forwarded to a colleague: no slang, no emoji, well-structured."
  }
};

/** An avatar is a short mark: an emoji or a few letters, or "" for the spark. */
export const AVATAR_MAX = 16;

export function isReplyStyle(value: unknown): value is ReplyStyle {
  return typeof value === "string" && value in REPLY_STYLES;
}
