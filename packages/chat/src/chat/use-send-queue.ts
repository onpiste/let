import type { UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";

import {
  sentAlone,
  takeBatch,
  withoutWithdrawn,
  type ReplyQuote
} from "@runlet/shared";

import { chatApi, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";

type PendingMessage = {
  parts: UIMessage["parts"];
  /** The message it replies to, if any. */
  replyTo: ReplyQuote | null;
  /** Extra metadata from the host (see ChatHost). */
  metadata?: Record<string, unknown>;
};

export type QueuedMessage = PendingMessage & { id: number };

/** The message as useAgentChat takes it. */
function userMessage({ parts, replyTo, metadata }: PendingMessage) {
  return {
    id: crypto.randomUUID(),
    role: "user" as const,
    parts,
    metadata: {
      ...metadata,
      createdAt: Date.now(),
      ...(replyTo && { replyTo })
    }
  };
}

/**
 * Sends messages. Those written while the assistant is still answering wait
 * and go out together, for one reply, when the turn ends. Each asks the
 * server to withdraw the reply in progress, which ends the turn at once if
 * it had said nothing yet, or after the tools it is running
 * (`ChatRpc.withdrawReply`), so messages sent in quick succession are
 * answered as one. Mirrors `ChatStore.swift` send,
 * `withdrawReply` and `sendQueue`.
 */
export function useSendQueue({
  agent,
  busy,
  setMessages,
  sendMessage
}: {
  agent: AgentHandle;
  busy: boolean;
  setMessages: (update: (shown: UIMessage[]) => UIMessage[]) => void;
  sendMessage: (message: UIMessage) => Promise<void>;
}) {
  const [queue, setQueue] = useState<QueuedMessage[]>([]);
  // The server drops a withdrawn reply a little after its turn ends; the
  // next request has to come after that.
  const [withdrawing, setWithdrawing] = useState(0);
  // A reply was withdrawn; what's shown of it goes once its turn has ended.
  const dropReply = useRef(false);
  const nextId = useRef(0);
  const blocked = busy || withdrawing > 0;

  const sendAll = (pending: PendingMessage[]) => {
    const outgoing = pending.map(userMessage);
    const latest = outgoing.pop();
    if (!latest) return;
    if (outgoing.length) setMessages((shown) => [...shown, ...outgoing]);
    void sendMessage(latest);
  };

  const send = (message: PendingMessage) => {
    if (!blocked) {
      sendAll([message]);
      return;
    }
    setQueue((q) => [...q, { ...message, id: nextId.current++ }]);
    // One that is sent alone couldn't share the reply anyway.
    if (sentAlone(message)) return;
    setWithdrawing((n) => n + 1);
    chatApi(agent)
      .withdrawReply()
      .then((withdrawn) => {
        if (withdrawn) dropReply.current = true;
      })
      // The messages wait for the reply to end, as they would anyway.
      .catch((e: unknown) =>
        devLog.warn("chat", "Withdrawing the reply failed", {
          error: String(e)
        })
      )
      .finally(() => setWithdrawing((n) => n - 1));
  };

  const remove = (id: number) => {
    const left = queue.filter((m) => m.id !== id);
    setQueue(left);
    if (left.length) return;
    // The reply was to stop for these messages; now it needn't.
    chatApi(agent)
      .finishReply()
      .catch((e: unknown) =>
        devLog.warn("chat", "Resuming the reply failed", { error: String(e) })
      );
  };

  // Sending only on the blocked -> free edge: `busy` lags behind `sendAll`,
  // so reacting to the queue itself would send the rest right after.
  const wasBlocked = useRef(false);
  useEffect(() => {
    const freed = wasBlocked.current && !blocked;
    wasBlocked.current = blocked;
    if (!freed) return;
    if (dropReply.current) setMessages((shown) => withoutWithdrawn(shown));
    dropReply.current = false;
    if (queue.length === 0) return;
    const { batch, rest } = takeBatch(queue);
    setQueue(rest);
    sendAll(batch);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- edge-triggered
  }, [blocked]);

  return { queue, send, remove };
}
