import type { ChatSummary } from "./chats";

/**
 * Where a chat sits in the history list, by the calendar day of its last
 * change in the viewer's time zone. Web and iOS (`ChatGroups.swift`) use the
 * same buckets and labels.
 */
export type ChatGroup = "today" | "yesterday" | "week" | "month" | "older";

export const CHAT_GROUP_LABELS: Record<ChatGroup, string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Previous 7 days",
  month: "Previous 30 days",
  older: "Older"
};

const DAY_MS = 86_400_000;

/** Days since an epoch, counting local calendar days rather than hours. */
function localDay(at: number) {
  const d = new Date(at);
  return Math.round(
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS
  );
}

/** The group for a chat last changed at `at`, seen at `now` (both ms). */
export function chatGroup(at: number, now: number): ChatGroup {
  const days = localDay(now) - localDay(at);
  // A clock a little ahead of the server's puts the newest chats "tomorrow".
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return "week";
  if (days < 30) return "month";
  return "older";
}

/**
 * Splits a newest-first list into runs of one group each. A chat whose date
 * can't be read joins the group before it rather than starting a new one.
 */
export function groupChats<T extends Pick<ChatSummary, "updatedAt">>(
  chats: T[],
  now: number
): { group: ChatGroup; chats: T[] }[] {
  const groups: { group: ChatGroup; chats: T[] }[] = [];
  for (const chat of chats) {
    const at = Date.parse(chat.updatedAt);
    const last = groups.at(-1);
    const group = Number.isNaN(at)
      ? (last?.group ?? "older")
      : chatGroup(at, now);
    if (last?.group === group) last.chats.push(chat);
    else groups.push({ group, chats: [chat] });
  }
  return groups;
}
