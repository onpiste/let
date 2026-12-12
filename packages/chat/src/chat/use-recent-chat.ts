import { useEffect, useState } from "react";

import { chatToContinue, type ChatSummary } from "@cot/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";

/**
 * The conversation a new chat offers to continue, so starting afresh never
 * loses the thread. Asked again whenever another chat opens. Mirrors
 * `ChatStore.loadRecentChat` on iOS.
 */
export function useRecentChat(
  agent: AgentHandle,
  connected: boolean,
  chatId: string | null
) {
  const [recent, setRecent] = useState<ChatSummary | null>(null);
  useEffect(() => {
    if (!connected) return;
    let live = true;
    api(agent)
      .listChatPage()
      .then((page) => {
        if (live) setRecent(chatToContinue(page, chatId));
      })
      .catch((e: unknown) =>
        devLog.warn("chat", "Loading the recent chat failed", {
          error: String(e)
        })
      );
    return () => {
      live = false;
    };
  }, [agent, connected, chatId]);
  return recent;
}
