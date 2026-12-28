import { useCallback, useState } from "react";

import type {
  AssistantRpc,
  BrowserLinkStatus,
  ServerEvent
} from "@runlet/shared";

/**
 * Whether the Runlet browser extension is linked, so chats can use the
 * user's browser: loaded on every (re)connect, then kept current by the
 * server's `browser` events. Mirrors `ChatStore+Browser.swift` on iOS.
 */
export function useBrowserStatus() {
  const [browser, setBrowser] = useState<BrowserLinkStatus | null>(null);

  const load = useCallback((rpc: AssistantRpc) => {
    rpc
      .getBrowserStatus()
      .then(setBrowser)
      // A server from before the browser link; the indicator stays hidden.
      .catch(() => setBrowser(null));
  }, []);

  const onEvent = useCallback((event: Partial<ServerEvent>) => {
    if (event.type === "browser" && event.status) setBrowser(event.status);
  }, []);

  return { browser, load, onEvent };
}
