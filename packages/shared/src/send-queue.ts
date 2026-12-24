/**
 * Messages sent while the assistant is still busy with an earlier one. They
 * wait in the client and go out together, as separate messages answered by
 * one reply. ChatStore.swift does the same on iOS, which has no page
 * questions and so always sends the whole queue.
 */

type Queued = { metadata?: Record<string, unknown> };

/**
 * Whether a message needs a turn of its own: a page question (page-ask.ts)
 * is answered without tools, which would hobble whatever it was sent with.
 */
export function sentAlone(message: Queued) {
  return message.metadata?.pageAsk !== undefined;
}

/** The messages to send next, in order, and those left for the turn after. */
export function takeBatch<T extends Queued>(
  queue: readonly T[]
): { batch: T[]; rest: T[] } {
  const alone = queue.findIndex(sentAlone);
  // Up to the first page question, or just that one if it comes first.
  const size = alone === -1 ? queue.length : Math.max(alone, 1);
  return { batch: queue.slice(0, size), rest: queue.slice(size) };
}

type MessageLike = {
  role: string;
  parts: readonly { type: string; text?: string }[];
};

/** Whether a reply has said something or used a tool, so it has to stay. */
function hasAnswered(message: MessageLike) {
  return message.parts.some(
    (part) =>
      part.type === "dynamic-tool" ||
      part.type.startsWith("tool-") ||
      (part.type === "text" && Boolean(part.text?.trim()))
  );
}

/** The transcript without the withdrawn reply at its end, if one is there. */
export function withoutWithdrawn<T extends MessageLike>(
  messages: readonly T[]
): T[] {
  const last = messages.at(-1);
  return last?.role === "assistant" && !hasAnswered(last)
    ? messages.slice(0, -1)
    : [...messages];
}
