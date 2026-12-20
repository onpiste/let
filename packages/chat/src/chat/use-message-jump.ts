import type { UIMessage } from "ai";
import { useEffect, useRef } from "react";

import { messageAnchor } from "./reply-quote";

/**
 * Scrolls to the message `id` once it is in `messages`, one time: what a
 * notification opened (a task's result, a research report; chatPath in
 * @cot/shared). Moving up ends the list's following, as a user's scroll
 * does. Mirrors `jumpsToMessage` in MessageJump.swift.
 */
export function useMessageJump(messages: UIMessage[], id: string | null) {
  const done = useRef<string | null>(null);
  const present = id !== null && messages.some((m) => m.id === id);
  useEffect(() => {
    if (!present || !id || done.current === id) return;
    done.current = id;
    // Instant, so the scroll event ends following before more rows arrive.
    document.getElementById(messageAnchor(id))?.scrollIntoView({
      block: "start"
    });
  }, [present, id]);
}
