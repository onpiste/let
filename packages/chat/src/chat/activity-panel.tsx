import type { UIMessage } from "ai";
import { useEffect, useState } from "react";

import {
  activityEntries,
  type BrowserLinkStatus,
  CHAT_GROUP_LABELS,
  groupChats,
  pendingApprovals,
  type PublicSettings,
  type ResearchJob,
  SETTINGS_SECTIONS,
  type SettingsSection
} from "@cot/shared";

import { ChevronRight, X } from "../components/icons";
import type { AgentHandle } from "../lib/assistant-rpc";
import { ActivityLinks } from "./activity-links";
import { ActivityRow } from "./activity-row";
import { ApprovalMode } from "./approval-mode";
import { AssistantHeader } from "./assistant-header";
import { ResearchList } from "./research-list";
import { ToolChip } from "./tool-chip";

/** Entries shown at first, so a long chat leaves the rows below in reach. */
const RECENT = 10;

/** What the page knows about the assistant, and where its rows lead. */
export type ActivityMenu = {
  /** The assistant's own socket (not a chat's). */
  agent: AgentHandle;
  /** Null until loaded. */
  settings: PublicSettings | null;
  connected: boolean;
  browser: BrowserLinkStatus | null;
  research: ResearchJob[];
  unread: number;
  /** Settings changed here, as the server saved them. */
  onSettings: (settings: PublicSettings) => void;
  onTasks: () => void;
  onInbox: () => void;
  onSection: (section: SettingsSection) => void;
  onClose: () => void;
};

/**
 * Behind the assistant's avatar, everything about the assistant rather than
 * the chat, top to bottom: who it is (and changing that), what waits for the
 * user's yes, its tasks and mail, what it did for each reply of the open chat
 * (thinking and tool calls, which the chat leaves out), and what it may do
 * and use. Mirrors `ActivityView.swift`.
 */
export function ActivityPanel({
  menu,
  busy,
  messages,
  toolLabels,
  onApproval
}: {
  menu: ActivityMenu;
  /** It is working on a reply in the open chat. */
  busy: boolean;
  messages: UIMessage[];
  toolLabels: Record<string, string>;
  onApproval: (id: string, approved: boolean) => void;
}) {
  // Slides out first, like the history drawer.
  const [closing, setClosing] = useState(false);
  const [all, setAll] = useState(false);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setClosing(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { settings, research } = menu;
  const name = settings?.assistantName ?? "Cot";
  const approvals = pendingApprovals(messages);
  const entries = activityEntries(messages);
  const groups = groupChats(all ? entries : entries.slice(0, RECENT), openedAt);
  const lastId = messages.at(-1)?.id;
  return (
    <>
      <button
        className={closing ? "history-backdrop closing" : "history-backdrop"}
        aria-label="Close"
        tabIndex={-1}
        onClick={() => setClosing(true)}
      />
      <aside
        className={closing ? "history activity closing" : "history activity"}
        aria-label={name}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) menu.onClose();
        }}
      >
        <button
          className="icon-btn"
          onClick={() => setClosing(true)}
          aria-label="Close"
        >
          <X />
        </button>
        <div className="activity-list">
          <AssistantHeader menu={menu} busy={busy || research.length > 0} />
          {approvals.length > 0 && (
            <section className="activity-section">
              <h2 className="history-group">Waiting for you</h2>
              {approvals.map((part, i) => (
                <ToolChip
                  key={i}
                  part={part}
                  labels={toolLabels}
                  onApproval={onApproval}
                />
              ))}
            </section>
          )}
          <ActivityLinks menu={menu} />
          {research.length > 0 && (
            <section className="activity-section">
              <h2 className="history-group">In progress</h2>
              <ResearchList jobs={research} />
            </section>
          )}
          {groups.map(({ group, chats: rows }) => (
            <section key={group}>
              <h2 className="history-group">{CHAT_GROUP_LABELS[group]}</h2>
              {rows.map((entry) => (
                <ActivityRow
                  key={entry.id}
                  entry={entry}
                  group={group}
                  running={busy && entry.id === lastId}
                  toolLabels={toolLabels}
                />
              ))}
            </section>
          ))}
          {!all && entries.length > RECENT && (
            <button className="history-nav" onClick={() => setAll(true)}>
              Show all activity
              <span className="activity-value">{entries.length}</span>
            </button>
          )}
          <section className="activity-section">
            <h2 className="history-group">Permissions and knowledge</h2>
            {settings && (
              <ApprovalMode
                agent={menu.agent}
                saved={settings.approvalMode}
                onSaved={menu.onSettings}
              />
            )}
            {(Object.keys(SETTINGS_SECTIONS) as SettingsSection[]).map((s) => (
              <button
                key={s}
                className="history-nav"
                onClick={() => menu.onSection(s)}
              >
                {SETTINGS_SECTIONS[s]}
                <span className="activity-value">
                  <ChevronRight />
                </span>
              </button>
            ))}
          </section>
        </div>
      </aside>
    </>
  );
}
