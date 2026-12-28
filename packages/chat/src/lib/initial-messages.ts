import type { UIMessage } from "ai";

import { runletFetch } from "./connection";

/**
 * Loads a chat's messages over HTTP, like the SDK's own loader does, for a
 * chat not already held on this device.
 */
export async function fetchInitialMessages({
  url
}: {
  url?: string;
}): Promise<UIMessage[]> {
  if (!url) return [];
  // The socket URL may carry a ticket; the fetch authenticates itself.
  const base = url.split("?")[0] ?? url;
  const res = await runletFetch(`${base}/get-messages`).catch(() => null);
  // Trust boundary: the server's UIMessage list.
  return res?.ok ? ((await res.json()) as UIMessage[]) : [];
}
