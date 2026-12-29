import { useState } from "react";

import { Monitor, Pencil } from "../components/icons";
import type { ActivityMenu } from "./activity-panel";
import { AssistantAvatar, assistantStatus } from "./assistant-avatar";
import { IdentityForm } from "./identity-form";

/**
 * The top of the panel behind the avatar: the assistant, its state and the
 * browser it may use; the avatar opens the form that changes who it is.
 * Mirrors `AssistantHeader.swift`.
 */
export function AssistantHeader({
  menu,
  busy
}: {
  menu: ActivityMenu;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { settings, connected, browser } = menu;
  const avatar = settings?.assistantAvatar ?? "";
  return (
    <header className="activity-head">
      <button
        className="avatar-edit"
        disabled={!settings}
        aria-expanded={editing}
        aria-label="Edit name, avatar and reply style"
        onClick={() => setEditing(!editing)}
      >
        <AssistantAvatar avatar={avatar} busy={busy} large />
        <span>
          <Pencil />
        </span>
      </button>
      <strong>{settings?.assistantName ?? "Cot"}</strong>
      <span className="activity-status">
        <span className={`status ${connected ? "on" : "off"}`} />
        {assistantStatus(connected, busy)}
      </span>
      {browser?.connected && (
        <span className="activity-status">
          <Monitor size={12} /> Can use {browser.name ?? "Chrome"}
        </span>
      )}
      {editing && settings && (
        <IdentityForm
          agent={menu.agent}
          saved={settings}
          onSaved={(next) => {
            menu.onSettings(next);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </header>
  );
}
