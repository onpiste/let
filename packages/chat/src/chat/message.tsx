import { code } from "@streamdown/code";
import { isToolUIPart, type UIMessage } from "ai";
import { useRef } from "react";
import { Streamdown } from "streamdown";

import {
  messageReplyTo,
  previewLinks,
  replyTruncated,
  type AskUserOutput,
  type ChatModel,
  type MessageVersion,
  type ReplyQuote
} from "@runlet/shared";

import { ChevronRight, Reply } from "../components/icons";
import { AttachmentTile } from "./attachment-tile";
import { LinkPreviews } from "./link-preview";
import { MarkdownImage } from "./markdown-image";
import { MessageActions } from "./message-actions";
import { MessageEdit } from "./message-edit";
import { assistantText, replyQuoteFor, userContent } from "./message-text";
import type { ModelGroup } from "./model-choices";
import { messageAnchor, QuotedMessage } from "./reply-quote";
import { Thinking } from "./thinking";
import { ToolChip } from "./tool-chip";
import { useSwipeReply } from "./use-swipe-reply";

const markdownComponents = { img: MarkdownImage };

/** What the messages can ask of the chat. */
export type MessageOps = {
  onApproval: (id: string, approved: boolean) => void;
  /** Sends the answer to an askUser question, which continues the reply. */
  onAnswer: (toolCallId: string, output: AskUserOutput) => void;
  /** Quote this message in the composer for a follow-up. */
  onReply: (quote: ReplyQuote) => void;
  /** Opens (id) or closes (null) the edit box of a user message. */
  onEditing: (id: string | null) => void;
  /** Replaces a user message and everything after it with a new answer. */
  onEdit: (id: string, text: string, keep?: number[]) => void;
  /**
   * Answers again in place of reply `id` (its old text stays as a version),
   * with `model` this once if given.
   */
  onRegenerate: (id: string, model?: ChatModel) => void;
  /** The models "Regenerate with…" offers; empty hides it. */
  regenerateModels: ModelGroup[];
  /** Carries on a reply cut off at the length limit. */
  onContinue: () => void;
  onVersion: (id: string, delta: number) => void;
};

/** One turn: a user bubble, or the assistant's text, reasoning and tools. */
export function Message({
  m,
  isLast,
  busy,
  editing,
  found,
  version,
  toolLabels,
  ops
}: {
  m: UIMessage;
  isLast: boolean;
  busy: boolean;
  /** Its edit box is open. */
  editing: boolean;
  /** The find bar's current match. */
  found: boolean;
  version?: MessageVersion;
  toolLabels: Record<string, string>;
  ops: MessageOps;
}) {
  const body = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const quote = replyQuoteFor(m);
  const reply = quote ? () => ops.onReply(quote) : undefined;
  useSwipeReply(row, editing ? undefined : reply);
  // Nothing rewrites the transcript while a reply is running.
  const idle = !busy;
  const className = `message ${found ? "found" : ""}`;
  if (m.role === "user") {
    const { text, files } = userContent(m);
    const replyTo = messageReplyTo(m);
    if (editing) {
      return (
        <div className={`${className} flex flex-col items-end gap-1`}>
          <MessageEdit
            text={text}
            files={files}
            onCancel={() => ops.onEditing(null)}
            onSave={(edited, keep) => {
              ops.onEditing(null);
              ops.onEdit(m.id, edited, keep);
            }}
          />
        </div>
      );
    }
    return (
      <div
        ref={row}
        id={messageAnchor(m.id)}
        className={`${className} relative flex flex-col items-end gap-1`}
      >
        {quote && <SwipeIcon />}
        {replyTo && <QuotedMessage quote={replyTo} />}
        {files.length > 0 && (
          <div className="attachments justify-end">
            {files.map((f, k) => (
              <AttachmentTile key={k} file={f} large />
            ))}
          </div>
        )}
        {text && <div className="bubble-user">{text}</div>}
        <LinkPreviews links={previewLinks(text, "user")} align="end" />
        {quote && (
          <MessageActions
            id={m.id}
            text={text || files.map((f) => f.name).join(", ")}
            align="end"
            version={version}
            onVersion={idle ? (d) => ops.onVersion(m.id, d) : undefined}
            onReply={reply}
            onEdit={idle ? () => ops.onEditing(m.id) : undefined}
          />
        )}
      </div>
    );
  }
  const answer = assistantText(m);
  const streaming = busy && isLast;
  return (
    <div
      ref={row}
      id={messageAnchor(m.id)}
      className={`${className} assistant relative`}
    >
      {quote && <SwipeIcon />}
      <div ref={body} className="reply-body">
        {m.parts.map((part, j) => {
          if (part.type === "reasoning") {
            return (
              <Thinking
                key={j}
                text={part.text}
                streaming={streaming && part.state !== "done"}
              />
            );
          }
          if (part.type === "text") {
            return (
              <Streamdown
                key={j}
                className="prose-runlet"
                plugins={{ code }}
                components={markdownComponents}
                isAnimating={streaming}
              >
                {part.text}
              </Streamdown>
            );
          }
          if (isToolUIPart(part)) {
            return (
              <ToolChip
                key={j}
                part={part}
                labels={toolLabels}
                onApproval={ops.onApproval}
                // Only the waiting reply's question; an older one was passed by.
                onAnswer={isLast && idle ? ops.onAnswer : undefined}
              />
            );
          }
          return null;
        })}
      </div>
      {!streaming && <LinkPreviews links={previewLinks(answer, "assistant")} />}
      {answer && !streaming && (
        <MessageActions
          id={m.id}
          text={answer}
          html={() => proseHtml(body.current)}
          version={version}
          speakable
          onVersion={idle ? (d) => ops.onVersion(m.id, d) : undefined}
          onReply={reply}
          onRegenerate={
            idle ? (model) => ops.onRegenerate(m.id, model) : undefined
          }
          regenerateModels={ops.regenerateModels}
        />
      )}
      {isLast && idle && replyTruncated(m) && (
        <button type="button" className="continue-btn" onClick={ops.onContinue}>
          Continue <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}

/** The arrow a pulled message uncovers (use-swipe-reply.ts). */
function SwipeIcon() {
  return (
    <span className="swipe-reply-icon" aria-hidden>
      <Reply size={16} />
    </span>
  );
}

/** The reply's rendered text, without reasoning, tools or code buttons. */
function proseHtml(root: HTMLElement | null) {
  if (!root) return undefined;
  const html = [...root.querySelectorAll(".prose-runlet")].map((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    for (const button of copy.querySelectorAll("button")) button.remove();
    return copy.innerHTML;
  });
  return html.length ? html.join("") : undefined;
}
