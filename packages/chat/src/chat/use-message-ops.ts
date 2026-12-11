import type { UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";

import type { MessageVersions } from "@cot/shared";

import { chatApi, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";
import { errorText } from "../lib/errors";
import type { MessageOps } from "./message";
import type { Notice } from "./notice-toast";

/**
 * What the messages ask of a chat beyond sending: edit, regenerate, step
 * between versions, delete, and rate a reply. Mirrors `ChatStore+Messages.swift`.
 */
export function useMessageOps({
  agent,
  messages,
  setMessages,
  regenerate,
  streaming,
  follow,
  onReply,
  onApproval,
  onNotice
}: {
  agent: AgentHandle;
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  regenerate: () => Promise<void>;
  /** A reply is being sent or streamed. */
  streaming: boolean;
  follow: () => void;
  onReply: MessageOps["onReply"];
  onApproval: MessageOps["onApproval"];
  onNotice: (notice: Notice) => void;
}) {
  // An edit counts as busy from its first request, so a message sent
  // meanwhile queues behind the edit's reply instead of racing it.
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [versions, setVersions] = useState<MessageVersions>({});
  const busy = editing || streaming;
  const shown = useRef(messages);
  useEffect(() => {
    shown.current = messages;
  }, [messages]);
  // The transcript before a regenerate, to put the old reply back if the
  // request fails before a new one arrives.
  const beforeRegenerate = useRef<UIMessage[] | null>(null);

  const fail = (title: string) => (e: unknown) =>
    onNotice({ icon: "⚠️", title, text: errorText(e) });

  // Which messages have other versions, asked again whenever the settled
  // transcript changes.
  const ids = busy ? null : messages.map((m) => m.id).join(",");
  useEffect(() => {
    if (!ids) return;
    let live = true;
    chatApi(agent)
      .listVersions()
      .then((v) => live && setVersions(v))
      .catch((e: unknown) =>
        devLog.warn("chat", "Listing versions failed", { error: String(e) })
      );
    return () => {
      live = false;
    };
  }, [agent, ids]);

  // Think keeps the old reply as a hidden branch; the chat shows the new one.
  const regenerateReply = () => {
    beforeRegenerate.current = messages;
    follow();
    regenerate().catch(fail("Can't regenerate"));
  };

  // The server swaps in the edited message (dropping what followed it),
  // then a regenerate request answers it like a normal send.
  const edit = async (id: string, text: string, keep?: number[]) => {
    if (busy) return;
    setEditing(true);
    try {
      // Trust boundary: the server's UIMessage.
      const edited = (await chatApi(agent).editMessage(
        id,
        text,
        keep
      )) as UIMessage;
      // What's shown now, not when the edit began: the server's broadcast
      // (or another device's) may have replaced it while the call ran.
      const now = shown.current;
      const at = now.findIndex((m) => m.id === id || m.id === edited.id);
      // Like iOS: if it's gone from what's shown, leave the transcript alone.
      if (at < 0) return;
      setMessages([...now.slice(0, at), edited]);
      follow();
      await regenerate();
    } catch (e) {
      fail("Can't edit")(e);
    } finally {
      setEditing(false);
    }
  };

  // The server sends the new transcript once it has changed.
  const ops: MessageOps = {
    onApproval,
    onReply,
    onEditing: setEditingId,
    onEdit: (id, text, keep) => void edit(id, text, keep),
    onRegenerate: regenerateReply,
    onVersion: (id, delta) =>
      void chatApi(agent)
        .showVersion(id, delta)
        .catch(fail("Can't show that version")),
    onFeedback: (id, value) =>
      void chatApi(agent)
        .setFeedback(id, value)
        .catch(fail("Can't save feedback")),
    onDelete: (id) =>
      void chatApi(agent).deleteMessage(id).catch(fail("Can't delete"))
  };

  /** A failed regenerate puts the old reply back (useAgentChat onError). */
  const restoreAfterError = () => {
    const saved = beforeRegenerate.current;
    beforeRegenerate.current = null;
    if (saved && shown.current[shown.current.length - 1]?.role === "user") {
      setMessages(saved);
    }
  };
  const settled = () => {
    beforeRegenerate.current = null;
  };

  /** ↑ in an empty box: edit the last thing the user said. */
  const editLast = () => {
    let last: UIMessage | undefined;
    for (const m of messages) if (m.role === "user") last = m;
    if (last && !busy) setEditingId(last.id);
    return Boolean(last && !busy);
  };

  return {
    busy,
    ops,
    // An emptied chat has no versions left, whatever was loaded before.
    versions: messages.length ? versions : {},
    editingId,
    editLast,
    restoreAfterError,
    settled
  };
}
