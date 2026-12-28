import { isToolUIPart, type UIMessage } from "ai";

import { INLINE_FILE, makeReplyQuote, type ReplyQuote } from "@runlet/shared";

import {
  inlinePreview,
  partPreview,
  type FilePreview
} from "../lib/file-preview";

/** A user message's typed text plus previews of the files attached to it. */
export function userContent(m: UIMessage) {
  const files: FilePreview[] = [];
  let text = "";
  for (const p of m.parts) {
    if (p.type === "file") files.push(partPreview(p, p.filename ?? "file"));
    if (p.type !== "text") continue;
    // Text files travel inline; show them as chips, not as a wall of text.
    text += p.text.replace(INLINE_FILE, (inline, name: string) => {
      files.push(inlinePreview(inline, name));
      return "";
    });
  }
  return { text: text.trim(), files };
}

/** An assistant message's answer text, for copying and sharing. */
export function assistantText(m: UIMessage) {
  return m.parts
    .flatMap((p) => (p.type === "text" ? [p.text.trim()] : []))
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Whether an assistant message shows anything yet. A reply starts as an
 * empty message (or one holding only step markers) well before its first
 * token, so the typing dots stay until there is text, reasoning or a tool
 * call to show (ChatMessage.swift `hasVisibleContent`).
 */
export function hasVisibleContent(m: UIMessage) {
  return m.parts.some(
    (p) =>
      isToolUIPart(p) ||
      ((p.type === "text" || p.type === "reasoning") && p.text.trim() !== "")
  );
}

/** The quote a reply to this message carries (ReplyQuote.swift `make`). */
export function replyQuoteFor(m: UIMessage): ReplyQuote | null {
  if (m.role === "user") {
    const { text, files } = userContent(m);
    const names = files.map((f) => f.name).join(", ");
    return makeReplyQuote(m.id, "user", text || names);
  }
  return makeReplyQuote(m.id, "assistant", assistantText(m));
}
