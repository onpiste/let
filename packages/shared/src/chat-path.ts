/** Which chat, and optionally which message in it, a path opens. */
export type ChatTarget = { chatId: string; messageId: string | null };

/**
 * The web path that opens a chat, scrolled to one message if given. Push
 * alerts for a task's result or a research report carry it, so a tap lands
 * on that reply (the iOS app reads the same path, like `inboxPath`). Not
 * under `/chat`, which the Worker routes to the assistant's socket.
 */
export function chatPath(chatId: string, messageId?: string) {
  const chat = `/chats/${encodeURIComponent(chatId)}`;
  return messageId ? `${chat}/${encodeURIComponent(messageId)}` : chat;
}

/** The chat (and message) in a chat path, or null for another path. */
export function chatTargetFromPath(path: string): ChatTarget | null {
  const match = /^\/chats\/([^/]+)(?:\/([^/]+))?\/?$/.exec(path);
  if (!match?.[1]) return null;
  try {
    return {
      chatId: decodeURIComponent(match[1]),
      messageId: match[2] ? decodeURIComponent(match[2]) : null
    };
  } catch {
    // A malformed escape: not a path we made.
    return null;
  }
}
