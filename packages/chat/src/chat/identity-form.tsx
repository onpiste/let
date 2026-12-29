import { useState, type FormEvent } from "react";

import {
  AVATAR_MAX,
  type PublicSettings,
  REPLY_STYLES,
  type ReplyStyle,
  settingsChanges
} from "@cot/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";

/**
 * Who the assistant is: its mark, its name and the tone of its replies.
 * Mirrors `IdentityForm` in AssistantHeader.swift.
 */
export function IdentityForm({
  agent,
  saved,
  onSaved,
  onCancel
}: {
  agent: AgentHandle;
  saved: PublicSettings;
  onSaved: (settings: PublicSettings) => void;
  onCancel: () => void;
}) {
  // What it opened with, so only what is edited here is sent.
  const [loaded] = useState(saved);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const patch = settingsChanges(loaded, draft);
      onSaved(await api(agent).updateSettings(patch));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form className="identity-form" onSubmit={(e) => void save(e)}>
      <label className="activity-field">
        <span>Avatar</span>
        <input
          value={draft.assistantAvatar}
          maxLength={AVATAR_MAX}
          placeholder="An emoji or a couple of letters"
          onChange={(e) =>
            setDraft({ ...draft, assistantAvatar: e.target.value })
          }
        />
      </label>
      <label className="activity-field">
        <span>Name</span>
        <input
          value={draft.assistantName}
          maxLength={40}
          onChange={(e) =>
            setDraft({ ...draft, assistantName: e.target.value })
          }
        />
      </label>
      <label className="activity-field">
        <span>Reply style</span>
        <select
          value={draft.replyStyle}
          onChange={(e) =>
            setDraft({ ...draft, replyStyle: e.target.value as ReplyStyle })
          }
        >
          {(Object.keys(REPLY_STYLES) as ReplyStyle[]).map((s) => (
            <option key={s} value={s}>
              {REPLY_STYLES[s].label}
            </option>
          ))}
        </select>
        <span className="muted">{REPLY_STYLES[draft.replyStyle].hint}</span>
      </label>
      {error && <p className="activity-field error">{error}</p>}
      <div className="identity-actions">
        <button type="button" className="link-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary-btn" disabled={busy}>
          Save
        </button>
      </div>
    </form>
  );
}
