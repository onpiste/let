import { useCallback, useState } from "react";

import type { AssistantRpc } from "@runlet/shared";

import { feedStatusOf } from "../lib/feed";

/**
 * How many stories the feed found since it was last opened, for the tab's
 * dot: loaded when the socket opens, then kept current by `feed` events.
 * Mirrors `ChatStore.feed` on iOS.
 */
export function useFeedUnseen() {
  const [unseen, setUnseen] = useState(0);

  const onEvent = useCallback((event: Record<string, unknown>) => {
    const status = feedStatusOf(event);
    if (status) setUnseen(status.unseen);
  }, []);

  const load = useCallback((rpc: AssistantRpc) => {
    rpc
      .getFeedStatus()
      .then((status) => setUnseen(status.unseen))
      // Only a dot: the feed page itself says what is wrong.
      .catch(() => setUnseen(0));
  }, []);

  return { unseen, onEvent, load };
}
