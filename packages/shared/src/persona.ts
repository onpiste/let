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

/**
 * The opening of the system prompt: who the assistant is. Users can replace
 * it in settings; `{name}` stands for the assistant's name. Mirrored as
 * `Persona.defaultText` in SettingsTypes.swift.
 */
export const DEFAULT_PERSONA =
  "You are {name}, a warm, thoughtful personal assistant. You talk like a trusted friend who happens to be very capable: concise, clear, never robotic.";

/** Longest persona a user may write. */
export const PERSONA_MAX = 2000;

/**
 * The persona as stored: "" when it is the default, so a later change to
 * DEFAULT_PERSONA reaches everyone who never customised it.
 */
export function normalizePersona(persona: string) {
  const trimmed = persona.trim();
  return trimmed === DEFAULT_PERSONA ? "" : trimmed;
}

/** The persona line for the prompt, with the assistant's name filled in. */
export function renderPersona(persona: string, name: string) {
  return (persona.trim() || DEFAULT_PERSONA).replaceAll("{name}", name);
}

/** An avatar is a short mark: an emoji or a few letters, or "" for the spark. */
export const AVATAR_MAX = 16;

export function isReplyStyle(value: unknown): value is ReplyStyle {
  return typeof value === "string" && value in REPLY_STYLES;
}
