import { useEffect, useLayoutEffect, useRef } from "react";

import { isSendEcho, type ReplyQuote, type SentText } from "@runlet/shared";

import { ArrowUp, Mic, Square } from "../components/icons";
import type { Attachment } from "../lib/attachments";
import { formatSize, partPreview } from "../lib/file-preview";
import type { SlashCommand } from "../lib/host";
import { AttachMenu } from "./attach-menu";
import { AttachmentTile } from "./attachment-tile";
import { ReplyPreview } from "./reply-quote";
import { SlashMenu } from "./slash-menu";
import { useSlashMenu } from "./use-slash-menu";
import { useVoiceInput } from "./use-voice-input";
import { VoiceBar } from "./voice-bar";

const MAX_HEIGHT = 200;

/**
 * The message box. Enter sends, Shift+Enter adds a line, and IME
 * composition (e.g. Chinese input) never sends early. Pasting a file or a
 * screenshot attaches it; ↑ in the empty box edits the last message. Laid out like the iOS
 * `ComposerView`: one tall pill holding the plus, the text and one trailing
 * button (mic while empty, send, queue or stop).
 */
export function Composer({
  value,
  busy,
  attachments,
  replyTo,
  commands,
  placeholder,
  onChange,
  onAttach,
  onPhoto,
  onError,
  onRemoveAttachment,
  onCancelReply,
  onSend,
  onCommand,
  onStop,
  onEditLast
}: {
  value: string;
  busy: boolean;
  attachments: Attachment[];
  /** The message being replied to, shown above the box. */
  replyTo: ReplyQuote | null;
  /** The host's `/` shortcuts, offered as the user types a slash. */
  commands?: SlashCommand[];
  /** Replaces the default hint (ChatHost.placeholder). */
  placeholder?: string;
  onChange: (value: string) => void;
  onAttach: (files: File[]) => void;
  onPhoto: (file: File) => void;
  onError: (message: string) => void;
  onRemoveAttachment: (index: number) => void;
  onCancelReply: () => void;
  onSend: () => void;
  /** A command picked from the slash menu that runs without text. */
  onCommand: (command: SlashCommand) => void;
  onStop: () => void;
  /** ↑ in the empty box; true if it opened an edit. */
  onEditLast?: () => boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const slash = useSlashMenu(value, commands, onChange, onCommand);

  // The transcript lands after an async upload; append to the live text.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const voice = useVoiceInput((text) => {
    const current = valueRef.current;
    onChange(current ? `${current} ${text}` : text);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, onError);
  // Size the box from its text whenever the text changes, however it changed:
  // typing, a prefill from a task or reminder, a transcript, or a send that
  // clears it. It remounts after the voice bar, so re-measure then too.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const autosize = () => {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
      // Only scroll once the text outgrows the cap; otherwise browsers show
      // an empty scrollbar on a short box.
      el.style.overflowY = el.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
    };
    autosize();
    // A narrower window wraps the same text onto more lines.
    window.addEventListener("resize", autosize);
    return () => window.removeEventListener("resize", autosize);
  }, [value, voice.state]);

  // Choosing Reply moves the cursor here, ready for the follow-up.
  const replyId = replyTo?.id;
  useEffect(() => {
    if (replyId) textareaRef.current?.focus();
  }, [replyId]);

  const canSend = value.trim() !== "" || attachments.length > 0;

  const sentRef = useRef<SentText | null>(null);

  const send = () => {
    if (!canSend) return;
    sentRef.current = { text: value, at: Date.now() };
    onSend();
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  /** Takes an edit, unless it is dictation writing the sent message back. */
  const edit = (el: HTMLTextAreaElement, pasted: boolean) => {
    if (!pasted && isSendEcho(sentRef.current, value, el.value, Date.now())) {
      // Skipping onChange makes React restore the empty box. Leaving the box
      // for a moment ends the dictation, or it would write again.
      el.blur();
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    onChange(el.value);
  };

  return (
    <footer className="composer-wrap">
      {replyTo && <ReplyPreview quote={replyTo} onCancel={onCancelReply} />}
      {attachments.length > 0 && (
        <div className="attachments">
          {attachments.map((a, i) => (
            <AttachmentTile
              key={`${a.name}-${i}`}
              file={partPreview(a.part, a.name)}
              detail={formatSize(a.size)}
              onRemove={() => onRemoveAttachment(i)}
            />
          ))}
        </div>
      )}
      <SlashMenu
        items={slash.items}
        active={slash.active}
        onPick={(c) => {
          slash.pick(c);
          textareaRef.current?.focus();
        }}
      />
      {voice.state !== "idle" ? (
        <VoiceBar
          state={voice.state}
          analyser={voice.analyser}
          onCancel={voice.cancel}
          onConfirm={voice.confirm}
        />
      ) : (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="composer-box">
            <AttachMenu onAttach={onAttach} onPhoto={onPhoto} />
            <textarea
              ref={textareaRef}
              value={value}
              rows={1}
              placeholder={
                placeholder ??
                (commands?.length
                  ? "Message Runlet or type /"
                  : "Message Runlet…")
              }
              onChange={(e) => {
                const { nativeEvent } = e;
                edit(
                  e.target,
                  nativeEvent instanceof InputEvent &&
                    nativeEvent.inputType === "insertFromPaste"
                );
              }}
              // Pasted screenshots and files attach instead of vanishing.
              onPaste={(e) => {
                const files = [...e.clipboardData.files];
                if (files.length === 0) return;
                e.preventDefault();
                onAttach(files);
              }}
              onKeyDown={(e) => {
                if (slash.onKeyDown(e)) return;
                if (
                  e.key === "ArrowUp" &&
                  value === "" &&
                  !e.nativeEvent.isComposing &&
                  onEditLast?.()
                ) {
                  e.preventDefault();
                  return;
                }
                if (e.key === "Escape" && replyTo) {
                  e.preventDefault();
                  onCancelReply();
                  return;
                }
                // Esc stops a reply the way the stop button does.
                if (e.key === "Escape" && busy) {
                  e.preventDefault();
                  onStop();
                  return;
                }
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {canSend ? (
              <button type="submit" className="send-btn" aria-label="Send">
                <ArrowUp size={18} />
              </button>
            ) : busy ? (
              <button
                type="button"
                className="send-btn"
                onClick={onStop}
                aria-label="Stop"
                title="Stop (Esc)"
              >
                <Square size={18} />
              </button>
            ) : (
              voice.supported && (
                <button
                  type="button"
                  className="mic-btn"
                  onClick={voice.start}
                  aria-label="Voice input"
                  title="Voice input"
                >
                  <Mic size={18} />
                </button>
              )
            )}
          </div>
        </form>
      )}
    </footer>
  );
}
