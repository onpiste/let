import type { FeedStatus } from "@runlet/shared";

/** The status a `feed` server event carries, or null for another event. */
export function feedStatusOf(event: Record<string, unknown>) {
  const { type, status } = event;
  return type === "feed" && typeof status === "object" && status !== null
    ? // The server sends it as a ServerEvent.
      (status as FeedStatus)
    : null;
}
