import type { ModelMessage, UIMessage } from "ai";

import { withReplyContext } from "./reply-context";

/** About how many tokens of the main chat the model gets to see. */
const MAX_TOKENS = 60_000;
/**
 * Older messages leave in steps this big, not one by one: the start of what
 * the model sees then stays the same for many turns, so it stays cached.
 */
const STEP_TOKENS = 20_000;
/** An image or file, whose data says nothing about its cost. */
const FILE_TOKENS = 1_000;

/** Rough: four characters of ASCII to a token, one of anything else. */
function textTokens(text: string) {
  const other = text.replace(/[\0-\x7f]/g, "").length;
  return Math.ceil((text.length - other) / 4) + other;
}

function messageTokens({ content }: ModelMessage) {
  if (typeof content === "string") return textTokens(content);
  let tokens = 0;
  for (const part of content) {
    if (part.type === "file" || part.type === "image") tokens += FILE_TOKENS;
    else tokens += textTokens(JSON.stringify(part));
  }
  return tokens;
}

/**
 * The end of a conversation that never ends (the main chat), as much as fits
 * `max`. It starts at a user message, so no tool result loses its call, and
 * always holds the last one. The user still sees every message, and the
 * model can search the ones left out (`searchChats`).
 */
export function recentMessages(
  messages: ModelMessage[],
  max = MAX_TOKENS,
  step = STEP_TOKENS
): ModelMessage[] {
  const sizes = messages.map(messageTokens);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total <= max) return messages;
  const drop = Math.ceil((total - max) / step) * step;
  let dropped = 0;
  let start = 0;
  for (const [i, message] of messages.entries()) {
    if (message.role === "user") {
      start = i;
      if (dropped >= drop) break;
    }
    dropped += sizes[i] ?? 0;
  }
  return messages.slice(start);
}

/**
 * What the model sees of a chat: all of it, or the recent part of the main
 * one, which never ends; replies with the message they quote.
 */
export function turnMessages(
  ui: readonly UIMessage[],
  model: ModelMessage[],
  main: boolean
) {
  const recent = main ? recentMessages(model) : model;
  return withReplyContext(ui, recent) ?? recent;
}
