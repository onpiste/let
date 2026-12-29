import type { UIMessage } from "ai";
import { useEffect, useState } from "react";

import { activityEntries, CHAT_GROUP_LABELS, groupChats } from "@cot/shared";

import { X } from "../components/icons";
import { ActivityRow } from "./activity-row";
import { AssistantAvatar, assistantStatus } from "./assistant-avatar";

/**
 * Behind the assistant's avatar: who it is, whether it is working, and what
 * it did for each reply of the open chat (thinking and tool calls, which the
 * chat leaves out), newest first by day. Mirrors `ActivityView.swift`.
 */
export function ActivityPanel({
  name,
  avatar,
  connected,
  busy,
  messages,
  toolLabels,
  onClose
}: {
  name: string;
  /** "" shows the spark. */
  avatar: string;
  connected: boolean;
  busy: boolean;
  messages: UIMessage[];
  toolLabels: Record<string, string>;
  onClose: () => void;
}) {
  // Slides out first, like the history drawer.
  const [closing, setClosing] = useState(false);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setClosing(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = groupChats(activityEntries(messages), openedAt);
  const lastId = messages.at(-1)?.id;
  return (
    <>
      <button
        className={closing ? "history-backdrop closing" : "history-backdrop"}
        aria-label="Close activity"
        tabIndex={-1}
        onClick={() => setClosing(true)}
      />
      <aside
        className={closing ? "history activity closing" : "history activity"}
        aria-label={`${name}'s activity`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose();
        }}
      >
        <button
          className="icon-btn"
          onClick={() => setClosing(true)}
          aria-label="Close"
        >
          <X />
        </button>
        <header className="activity-head">
          <AssistantAvatar avatar={avatar} busy={busy} large />
          <strong>{name}</strong>
          <span className="activity-status">
            <span className={`status ${connected ? "on" : "off"}`} />
            {assistantStatus(connected, busy)}
          </span>
        </header>
        <div className="activity-list">
          {groups.length === 0 && (
            <p className="muted">
              Nothing yet. What {name} thinks and does for your replies in this
              chat shows up here.
            </p>
          )}
          {groups.map(({ group, chats: entries }) => (
            <section key={group}>
              <h2 className="history-group">{CHAT_GROUP_LABELS[group]}</h2>
              {entries.map((entry) => (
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
        </div>
      </aside>
    </>
  );
}
