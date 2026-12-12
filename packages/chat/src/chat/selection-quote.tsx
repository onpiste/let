import { useEffect, useState, type RefObject } from "react";

import { makeReplyQuote, type ReplyQuote } from "@cot/shared";

import { Reply } from "../components/icons";
import { messageAnchor } from "./reply-quote";

const ANCHOR_PREFIX = messageAnchor("");

/** The message element a selection lies wholly within, if any. */
function messageOf(node: Node | null) {
  const el = node instanceof Element ? node : (node?.parentElement ?? null);
  const message = el?.closest(`[id^="${ANCHOR_PREFIX}"]`);
  return message instanceof HTMLElement ? message : null;
}

/**
 * "Quote" floating over text selected inside one message: replies to just
 * that passage instead of the whole message. Mirrors the "Quote part…"
 * sheet in `MessageRow.swift` (iOS can't add to the system text menu).
 */
export function SelectionQuote({
  scrollRef,
  onQuote
}: {
  /** The scrolling transcript; the button is placed inside it. */
  scrollRef: RefObject<HTMLElement | null>;
  onQuote: (quote: ReplyQuote) => void;
}) {
  const [pick, setPick] = useState<{
    quote: ReplyQuote;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    const update = () => {
      const selection = document.getSelection();
      const root = scrollRef.current;
      if (!selection || selection.isCollapsed || !root) {
        setPick(null);
        return;
      }
      const message = messageOf(selection.anchorNode);
      const text = selection.toString();
      if (
        !message ||
        message !== messageOf(selection.focusNode) ||
        !root.contains(message)
      ) {
        setPick(null);
        return;
      }
      const id = message.id.slice(ANCHOR_PREFIX.length);
      const role = message.classList.contains("assistant")
        ? "assistant"
        : "user";
      const quote = makeReplyQuote(id, role, text);
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const box = root.getBoundingClientRect();
      setPick(
        quote && {
          quote,
          top: rect.top - box.top + root.scrollTop - 40,
          left: rect.left - box.left + rect.width / 2
        }
      );
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, [scrollRef]);

  if (!pick) return null;
  return (
    <button
      type="button"
      className="selection-quote"
      style={{ top: Math.max(pick.top, 4), left: pick.left }}
      // Keep the selection: a mousedown would clear it before the click.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onQuote(pick.quote);
        document.getSelection()?.removeAllRanges();
      }}
    >
      <Reply size={16} /> Quote
    </button>
  );
}
