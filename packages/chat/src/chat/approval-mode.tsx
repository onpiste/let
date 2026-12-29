import { useState } from "react";

import {
  APPROVAL_MODES,
  type ApprovalMode as Mode,
  type PublicSettings
} from "@cot/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";

/**
 * When commands and file writes ask first; saved as soon as it is picked.
 * Mirrors `ApprovalModePicker` in AssistantHeader.swift.
 */
export function ApprovalMode({
  agent,
  saved,
  onSaved
}: {
  agent: AgentHandle;
  saved: Mode;
  onSaved: (settings: PublicSettings) => void;
}) {
  // The pick on its way to the server; `saved` shows again if it fails.
  const [pending, setPending] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mode = pending ?? saved;

  const choose = async (approvalMode: Mode) => {
    setPending(approvalMode);
    setError(null);
    try {
      onSaved(await api(agent).updateSettings({ approvalMode }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(null);
    }
  };

  return (
    <label className="activity-field">
      <span>Commands and file writes</span>
      <select
        value={mode}
        disabled={pending !== null}
        onChange={(e) => void choose(e.target.value as Mode)}
      >
        {(Object.keys(APPROVAL_MODES) as Mode[]).map((m) => (
          <option key={m} value={m}>
            {APPROVAL_MODES[m].label}
          </option>
        ))}
      </select>
      <span className={mode === "yolo" ? "error" : "muted"}>
        {APPROVAL_MODES[mode].hint}
      </span>
      {error && <span className="error">{error}</span>}
    </label>
  );
}
