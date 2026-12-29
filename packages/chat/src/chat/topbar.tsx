import type { ReactNode } from "react";

import { Clock, LogOut, Plus } from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import { assistantStatus, AssistantAvatar } from "./assistant-avatar";
import { shortcutLabel } from "./use-shortcuts";

/**
 * The chat page's top bar: history (the main chat leads its list) and the
 * assistant's avatar on the left, with its connection and how many things
 * wait behind it (unread mail, approvals); new chat on the right. The side panel adds the theme and sign-out, which the web keeps in
 * Settings. Mirrors `ChatToolbar.swift`.
 */
export function TopBar({
  connected,
  busy,
  name,
  avatar,
  onActivity,
  approvals,
  unread,
  signOutLabel,
  onHistory,
  onNewChat,
  onSignOut
}: {
  connected: boolean;
  /** The assistant is working on a reply. */
  busy: boolean;
  /** The assistant's name and avatar from settings ("" shows the spark). */
  name: string;
  avatar: string;
  onActivity: () => void;
  /** Calls waiting for a yes or no. */
  approvals: number;
  unread: number;
  signOutLabel: string;
  onHistory: () => void;
  onNewChat: () => void;
  onSignOut?: () => void;
}) {
  const icon = (label: string, child: ReactNode, onClick: () => void) => (
    <button
      className="icon-btn"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {child}
    </button>
  );
  const waiting = approvals + unread;
  const about = [
    assistantStatus(connected, busy),
    ...(approvals > 0 ? [`${approvals} to approve`] : []),
    ...(unread > 0 ? [`${unread} unread`] : [])
  ].join(", ");
  return (
    <header className="topbar">
      <div className="topbar-group">
        {icon(`History (${shortcutLabel("K")})`, <Clock />, onHistory)}
        <button
          className="icon-btn avatar-btn"
          onClick={onActivity}
          aria-label={`${name}: ${about}`}
          title={`${name}: ${about}`}
        >
          <AssistantAvatar avatar={avatar} busy={busy} />
          <span className={`status ${connected ? "on" : "off"}`} />
          {waiting > 0 && (
            <span className="badge">{waiting > 99 ? "99+" : waiting}</span>
          )}
        </button>
      </div>
      <div className="topbar-group">
        {icon(`New chat (${shortcutLabel("O", true)})`, <Plus />, onNewChat)}
        {onSignOut && (
          <>
            <ThemeToggle />
            {icon(signOutLabel, <LogOut />, onSignOut)}
          </>
        )}
      </div>
    </header>
  );
}
