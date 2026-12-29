import { useCallback, useState } from "react";

import type { AssistantRpc } from "@cot/shared";

import { feedStatusOf } from "./feed";
import { unreadOf } from "./inbox";

export interface TabCounts {
  /** Stories the feed found since it was last opened. */
  unseen: number;
  /** Unread mail. */
  unread: number;
}

/**
 * What the main tabs mark: loaded when a page's socket opens, then kept
 * current by `feed`, `email` and `inbox` events (mail read or archived on
 * another device). Mirrors `ChatStore.feed` and `unreadEmails` on iOS.
 */
export function useTabCounts() {
  const [unseen, setUnseen] = useState(0);
  const [unread, setUnread] = useState(0);

  const onEvent = useCallback((event: Record<string, unknown>) => {
    const status = feedStatusOf(event);
    if (status) setUnseen(status.unseen);
    const count = unreadOf(event);
    if (count !== null) setUnread(count);
  }, []);

  const load = useCallback((rpc: AssistantRpc) => {
    rpc
      .getFeedStatus()
      .then((status) => setUnseen(status.unseen))
      // Only a dot: the feed page itself says what is wrong.
      .catch(() => setUnseen(0));
    rpc
      .listInbox(false, 0)
      .then((page) => setUnread(page.unread))
      // The deployment may have email turned off; the badge just stays empty.
      .catch(() => setUnread(0));
  }, []);

  const counts: TabCounts = { unseen, unread };
  return { counts, onEvent, load };
}
