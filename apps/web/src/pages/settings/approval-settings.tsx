import { useState } from "react";

import { api, type AgentHandle } from "@cot/chat/lib/assistant-rpc";
import { errorText } from "@cot/chat/lib/errors";
import {
  APPROVAL_MODES,
  type ApprovalMode,
  type PublicSettings
} from "@cot/shared";

/**
 * When commands and file writes ask first. Saved as soon as it is picked,
 * not with the form's Save button further down, which was easy to miss: the
 * choice then looked made but was gone after a reload. Mirrors the
 * Approvals section in AssistantSection.swift.
 */
export function ApprovalSettings({
  agent,
  saved,
  onSaved
}: {
  agent: AgentHandle;
  saved: ApprovalMode;
  onSaved: (settings: PublicSettings) => void;
}) {
  // The pick on its way to the server; `saved` shows again if it fails.
  const [pending, setPending] = useState<ApprovalMode | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mode = pending ?? saved;

  const choose = async (approvalMode: ApprovalMode) => {
    setPending(approvalMode);
    setStatus(null);
    setError(null);
    try {
      onSaved(await api(agent).updateSettings({ approvalMode }));
      setStatus("Saved");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      <h2>Approvals</h2>
      <label>
        <span>Commands and file writes</span>
        <select
          value={mode}
          disabled={pending !== null}
          onChange={(e) => void choose(e.target.value as ApprovalMode)}
        >
          {(Object.keys(APPROVAL_MODES) as ApprovalMode[]).map((m) => (
            <option key={m} value={m}>
              {APPROVAL_MODES[m].label}
            </option>
          ))}
        </select>
      </label>
      <p className={mode === "yolo" ? "error" : "muted"}>
        {APPROVAL_MODES[mode].hint}
      </p>
      {error && <p className="error">{error}</p>}
      {status && <p className="muted">{status}</p>}
    </>
  );
}
