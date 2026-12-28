import { useEffect, useState } from "react";

import { chatToContinue, mainChatId, type ChatSummary } from "@runlet/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";

/**
 * The conversation a new chat offers to continue, so starting afresh never
 * loses the thread, and the main chat's id (null until known). Asked again whenever another chat opens. Mirrors
 * `ChatStore.loadRecentChat` on iOS.
 */
export function useRecentChat(
  agent: AgentHandle,
  connected: boolean,
  chatId: string | null
) {
  const [recent, setRecent] = useState<ChatSummary | null>(null);
  const [mainId, setMainId] = useState<string | null>(null);
  useEffect(() => {
    if (!connected) return;
    let live = true;
    api(agent)
      .listChatPage()
      .then((page) => {
        if (!live) return;
        setRecent(chatToContinue(page, chatId));
        setMainId(mainChatId(page));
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
  return { recent, mainId };
}
