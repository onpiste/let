import type { ReactNode } from "react";

import { Clock, Home, LogOut, Plus } from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import { assistantStatus, AssistantAvatar } from "./assistant-avatar";
import { MainTabs } from "./main-tabs";
import { shortcutLabel } from "./use-shortcuts";

/**
 * The chat page's top bar: history, the way back to the main chat (from any
 * other) and the assistant's avatar on the left, with its connection and how
 * many things wait behind it (unread mail, approvals); the Chat / Feed tabs
 * in the middle (web only: the side panel has no feed); new chat on the
 * right. The side panel adds the theme and sign-out, which the web keeps in
 * Settings. Mirrors the toolbar in `ChatView.swift`.
 */
export function TopBar({
  connected,
  busy,
  name,
  avatar,
  onActivity,
  approvals,
  unread,
  feedUnseen,
  signOutLabel,
  onHistory,
  onMain,
  onNewChat,
  onFeed,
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
  /** Stories in the feed not seen yet. */
  feedUnseen: number;
  signOutLabel: string;
  onHistory: () => void;
  /** Opens the main chat; left out while it is the open one. */
  onMain?: () => void;
  onNewChat: () => void;
  onFeed?: () => void;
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
      <div className="flex items-center gap-1">
        {icon(`History (${shortcutLabel("K")})`, <Clock />, onHistory)}
        {onMain && icon("Main chat", <Home />, onMain)}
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
      {onFeed && <MainTabs page="chat" unseen={feedUnseen} onSwitch={onFeed} />}
      <div className="flex items-center gap-1">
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
