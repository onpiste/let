import { useState } from "react";

import { api, type AgentHandle } from "@runlet/chat/lib/assistant-rpc";
import { errorText } from "@runlet/chat/lib/errors";
import {
  ACCOUNT_EXPORT_PATH,
  CHATS_EXPORT_PATH,
  type User
} from "@runlet/shared";

/**
 * Who is signed in, the way out, and the account's data: export the chats,
 * download all of it, or delete all of it. Sign-out lives here rather than in the chat's
 * top bar, as in the Account section of `SettingsView.swift`.
 */
export function AccountSettings({
  user,
  agent,
  onSignOut
}: {
  user: User;
  agent: AgentHandle;
  onSignOut: () => void;
}) {
  /** Deleting asks for the email typed in again. */
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(agent).deleteAccount();
      onSignOut();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>Account</h2>
      <ul className="list">
        <li>
          <div>
            <div className="font-medium">Signed in as</div>
            <div className="muted small">{user.email}</div>
          </div>
          <button className="link-btn danger" onClick={onSignOut}>
            Sign out
          </button>
        </li>
        <li>
          <div>
            <div className="font-medium">Chat history</div>
            <div className="muted small">
              Every chat, archived ones too, as one Markdown file to read or
              keep.
            </div>
          </div>
          <a className="link-btn" href={CHATS_EXPORT_PATH} download>
            Export
          </a>
        </li>
        <li>
          <div>
            <div className="font-medium">Your data</div>
            <div className="muted small">
              Chats, memories, skills and settings as one JSON file (API keys
              left out).
            </div>
          </div>
          <a className="link-btn" href={ACCOUNT_EXPORT_PATH} download>
            Download
          </a>
        </li>
        <li>
          <div>
            <div className="font-medium">Delete account</div>
            <div className="muted small">
              Erases every chat, memory, skill, setting, scheduled task,
              connector, Telegram bot, email address and uploaded document. This
              can't be undone.
            </div>
          </div>
          {!confirming && (
            <button
              className="link-btn danger"
              onClick={() => setConfirming(true)}
            >
              Delete…
            </button>
          )}
        </li>
      </ul>
      {confirming && (
        <div className="stack-form">
          <label>
            <span>Type {user.email} to confirm</span>
            <input
              value={typed}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button
              className="primary-btn danger-btn"
              disabled={busy || typed.trim() !== user.email}
              onClick={() => void remove()}
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
            <button
              className="link-btn"
              onClick={() => {
                setConfirming(false);
                setTyped("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
