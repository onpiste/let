import { useCallback, useEffect, useState } from "react";

import { chatApi, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";

/**
 * Whether the chat on `agent`'s socket is archived, asked each time the
 * socket opens, and a way to bring it back. Mirrors `ChatStore.archived`.
 */
export function useArchived(
  agent: AgentHandle,
  onError: (text: string) => void
) {
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    const ask = () => {
      chatApi(agent)
        .archived()
        .then(setArchived)
        // Not knowing leaves the composer, which is what an old server has.
        .catch((e: unknown) => console.warn(`Archived check: ${String(e)}`));
    };
    if (agent.readyState === WebSocket.OPEN) ask();
    agent.addEventListener("open", ask);
    return () => agent.removeEventListener("open", ask);
  }, [agent]);

  const unarchive = useCallback(() => {
    chatApi(agent)
      .unarchive()
      .then(() => setArchived(false))
      .catch((e: unknown) => onError(errorText(e)));
  }, [agent, onError]);

  return { archived, unarchive };
}
