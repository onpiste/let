import { useState } from "react";

import type { FilePreview } from "../lib/file-preview";
import { AttachmentTile } from "./attachment-tile";

/**
 * A user message being edited in place of its bubble: its text, and its
 * attachments, any of which can be removed. Sending replaces the message
 * and everything after it with a new answer. Mirrors `MessageEditView` in
 * `MessageRow.swift`.
 */
export function MessageEdit({
  text,
  files,
  onSave,
  onCancel
}: {
  text: string;
  files: FilePreview[];
  /** `keep`: the files left, by index; undefined when none was removed. */
  onSave: (text: string, keep?: number[]) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  const [kept, setKept] = useState(() => files.map((_, i) => i));
  const canSave = value.trim() !== "" || kept.length > 0;

  const save = () => {
    if (!canSave) return;
    onSave(value, kept.length === files.length ? undefined : kept);
  };

  return (
    <form
      className="msg-edit"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {kept.length > 0 && (
        <div className="attachments">
          {kept.map((i) => {
            const file = files[i];
            return (
              file && (
                <AttachmentTile
                  key={i}
                  file={file}
                  onRemove={() => setKept(kept.filter((k) => k !== i))}
                />
              )
            );
          })}
        </div>
      )}
      <textarea
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the user asked to edit
        autoFocus
        aria-label="Edit message"
        rows={Math.min(8, Math.max(2, value.split("\n").length))}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            save();
          }
        }}
      />
      <div className="msg-edit-actions">
        <button type="button" className="link-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary-btn" disabled={!canSave}>
          Send
        </button>
      </div>
    </form>
  );
}
