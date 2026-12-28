import { useCallback, useState } from "react";

import type { ChatTarget } from "@runlet/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";

/**
 * The message a notification (`openAt`, from the page's address) or a
 * toast opened. `openMessage` switches to its chat, which the pane then
 * scrolls to it (useMessageJump); `markInUse` makes a chat the one in
 * use, as opening it from history does.
 */
export function useChatJump(
  agent: AgentHandle,
  openAt: ChatTarget | null | undefined,
  setChatId: (id: string) => void
) {
  const [jump, setJump] = useState<ChatTarget | null>(openAt ?? null);

  const markInUse = useCallback(
    (id: string) => {
      api(agent)
        .openChat(id)
        .catch((e: unknown) =>
          devLog.warn("chat", "Marking the open chat failed", {
            error: String(e)
          })
        );
    },
    [agent]
  );

  const openMessage = useCallback(
    (target: ChatTarget) => {
      // A new object, so the same message can be jumped to again.
      setJump({ ...target });
      setChatId(target.chatId);
      markInUse(target.chatId);
    },
    [setChatId, markInUse]
  );

  return { jump, openMessage, markInUse };
}
