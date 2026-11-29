import type { UIMessage } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ReplyQuote } from "@cot/shared";

export type QueuedMessage = {
  id: number;
  parts: UIMessage["parts"];
  /** The message it replies to, if any. */
  replyTo: ReplyQuote | null;
  /** Extra metadata from the host (see ChatHost). */
  metadata?: Record<string, unknown>;
};

type Send = (
  parts: UIMessage["parts"],
  replyTo: ReplyQuote | null,
  metadata?: Record<string, unknown>
) => void;

/**
 * Messages written while the assistant is still answering. The server only
 * ever sees one request at a time: when a turn ends, the next queued message
 * is sent.
 */
export function useSendQueue(busy: boolean, send: Send) {
  const [queue, setQueue] = useState<QueuedMessage[]>([]);
  const nextId = useRef(0);

  const enqueue = useCallback(
    (
      parts: UIMessage["parts"],
      replyTo: ReplyQuote | null,
      metadata?: Record<string, unknown>
    ) => {
      setQueue((q) => [
        ...q,
        { id: nextId.current++, parts, replyTo, metadata }
      ]);
    },
    []
  );

  const remove = useCallback((id: number) => {
    setQueue((q) => q.filter((m) => m.id !== id));
  }, []);

  const clear = useCallback(() => setQueue([]), []);

  // Sending only on the busy -> idle edge: `busy` lags behind `send`, so
  // reacting to the queue itself would fire the whole queue at once.
  const wasBusy = useRef(false);
  useEffect(() => {
    const finished = wasBusy.current && !busy;
    wasBusy.current = busy;
    const [next, ...rest] = queue;
    if (!finished || !next) return;
    setQueue(rest);
    send(next.parts, next.replyTo, next.metadata);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- edge-triggered
  }, [busy]);

  return { queue, enqueue, remove, clear };
}
