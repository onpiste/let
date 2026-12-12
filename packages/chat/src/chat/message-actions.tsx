import { useEffect, useState, type ReactNode } from "react";

import type { ChatModel, MessageVersion } from "@cot/shared";

import {
  Check,
  Copy,
  Pencil,
  Reply,
  Retry,
  Share,
  Speaker,
  Square
} from "../components/icons";
import {
  currentlySpeaking,
  onSpeakingChange,
  speak,
  speechSupported,
  stopSpeaking
} from "../lib/speech";
import type { ModelGroup } from "./chat-model-picker";
import { RegenerateMenu } from "./regenerate-menu";
import { VersionNav } from "./version-nav";

/**
 * The buttons under a message: its versions, reply, copy, edit (user
 * messages) or regenerate (replies; with another model from the chevron),
 * read aloud (replies) and share (the system sheet, where there is one).
 * Mirrors `MessageActions` and `MessageMenu` in `MessageRow.swift`.
 */
export function MessageActions({
  id,
  text,
  html,
  align = "start",
  version,
  speakable = false,
  onVersion,
  onReply,
  onEdit,
  onRegenerate,
  regenerateModels
}: {
  id: string;
  /** Copied as plain text (Markdown for replies) and spoken. */
  text: string;
  /** The rendered reply, copied beside the text so pastes keep formatting. */
  html?: () => string | undefined;
  align?: "start" | "end";
  version?: MessageVersion;
  /** Offer Read aloud (replies). */
  speakable?: boolean;
  onVersion?: (delta: number) => void;
  onReply?: () => void;
  onEdit?: () => void;
  /** Answers again; with a model, that one this once. */
  onRegenerate?: (model?: ChatModel) => void;
  /** The models "Regenerate with…" offers. */
  regenerateModels?: ModelGroup[];
}) {
  const [copied, setCopied] = useState(false);
  const speaking = useSpeaking(id);
  // The Web Share API is missing on most desktop browsers; hide the button
  // there rather than offer one that does nothing.
  const canShare = typeof navigator.share === "function";

  const copy = async () => {
    try {
      const rich = html?.();
      if (rich && typeof ClipboardItem === "function") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([text], { type: "text/plain" }),
            "text/html": new Blob([rich], { type: "text/html" })
          })
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked; the text is still selectable.
    }
  };

  const share = async () => {
    try {
      await navigator.share({ text });
    } catch {
      // Dismissed by the user, or the browser refused.
    }
  };

  const button = (label: string, icon: ReactNode, onClick: () => void) => (
    <button
      type="button"
      className="msg-action"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {icon}
    </button>
  );

  return (
    <div className={`msg-actions ${align === "end" ? "justify-end" : ""}`}>
      {version && onVersion && (
        <VersionNav version={version} onStep={onVersion} />
      )}
      {onReply && button("Reply", <Reply />, onReply)}
      {button(copied ? "Copied" : "Copy", copied ? <Check /> : <Copy />, () => {
        void copy();
      })}
      {onEdit && button("Edit", <Pencil />, onEdit)}
      {onRegenerate && button("Regenerate", <Retry />, () => onRegenerate())}
      {onRegenerate && regenerateModels && regenerateModels.length > 0 && (
        <RegenerateMenu groups={regenerateModels} onPick={onRegenerate} />
      )}
      {speakable &&
        speechSupported &&
        button(
          speaking ? "Stop reading" : "Read aloud",
          speaking ? <Square /> : <Speaker />,
          () => (speaking ? stopSpeaking() : speak(id, text))
        )}
      {canShare && button("Share", <Share />, () => void share())}
    </div>
  );
}

/** Whether this message is the one being read aloud. */
function useSpeaking(id: string) {
  const [speaking, setSpeaking] = useState(() => currentlySpeaking() === id);
  useEffect(
    () => onSpeakingChange((current) => setSpeaking(current === id)),
    [id]
  );
  return speaking;
}
