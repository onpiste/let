import type { UIMessage } from "ai";
import { useEffect, useRef } from "react";

import type { ChatTarget } from "@runlet/shared";

import { messageAnchor } from "./reply-quote";

/** A chat message to scroll to; null for none. */
export type MessageJump = ChatTarget | null;

/**
 * Scrolls to `target`'s message once it is in `messages`, once per target
 * object (a second click on the same toast jumps again): what a
 * notification or its toast opened (a task's result, a research report;
 * chatPath in @runlet/shared). Moving up ends the list's following, as a
 * user's scroll does. Mirrors `jumpsToMessage` in MessageJump.swift.
 */
export function useMessageJump(messages: UIMessage[], target: MessageJump) {
  const done = useRef<ChatTarget | null>(null);
  const id = target?.messageId ?? null;
  const present = id !== null && messages.some((m) => m.id === id);
  useEffect(() => {
    if (!present || !id || !target || done.current === target) return;
    done.current = target;
    // Instant, so the scroll event ends following before more rows arrive.
    document.getElementById(messageAnchor(id))?.scrollIntoView({
      block: "start"
    });
  }, [present, id, target]);
}
