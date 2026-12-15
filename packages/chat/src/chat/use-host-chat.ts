import { useEffect, useMemo, useRef, useState } from "react";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";
import type { ChatHost, OutgoingMessage } from "../lib/host";
import type { Notice } from "./notice-toast";

/**
 * The chat switches a host asks for (ChatHost.openChat, and `newChat` on
 * its outgoing message), for the extension's auto-summary. Returns the
 * host to hand the chat pane: a message bound for a new chat reaches it
 * only once that chat is open, so the old chat never sends it.
 */
export function useHostChat(
  agent: AgentHandle,
  host: ChatHost | undefined,
  setChatId: (id: string) => void,
  /** Opens a chat just created, so known to be empty. */
  openNewChat: (id: string) => void,
  onNotice: (notice: Notice) => void
) {
  const wanted = host?.openChat;
  // Each request opens its chat once, even when the effect runs again
  // with a new agent object after a reconnect.
  const opened = useRef<{ id: string } | null>(null);
  useEffect(() => {
    if (!wanted || opened.current === wanted) return;
    opened.current = wanted;
    setChatId(wanted.id);
    // Marks it as the chat in use, as opening it from history does.
    api(agent)
      .openChat(wanted.id)
      .catch((e: unknown) =>
        console.warn(`Marking the open chat failed: ${String(e)}`)
      );
  }, [wanted, agent, setChatId]);

  const outgoing = host?.outgoing;
  const started = useRef<OutgoingMessage | null>(null);
  const [ready, setReady] = useState<OutgoingMessage | null>(null);
  useEffect(() => {
    if (!outgoing?.newChat || started.current === outgoing) return;
    started.current = outgoing;
    api(agent)
      .newChat()
      .then((id) => {
        openNewChat(id);
        setReady(outgoing);
      })
      .catch((e: unknown) =>
        onNotice({
          icon: "⚠️",
          title: "Can't start a new chat",
          text: errorText(e)
        })
      );
  }, [outgoing, agent, openNewChat, onNotice]);

  return useMemo(
    () =>
      host && outgoing?.newChat && ready !== outgoing
        ? { ...host, outgoing: null }
        : host,
    [host, outgoing, ready]
  );
}
