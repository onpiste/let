import type { ReactNode } from "react";

import type { BrowserLinkStatus } from "@cot/shared";

import { Clock, Home, LogOut, Mail, Monitor, Plus } from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import { assistantStatus, AssistantAvatar } from "./assistant-avatar";
import { MainTabs } from "./main-tabs";
import { shortcutLabel } from "./use-shortcuts";

/**
 * The chat page's top bar: history, the way back to the main chat (from
 * any other), the assistant's avatar (its connection, and what it did behind
 * the replies: activity-panel.tsx) and (while the extension is linked) the user's
 * browser on the left; the Chat / Feed tabs in the middle (web only: the
 * side panel has no feed); new chat,
 * theme, inbox (and sign-out in the extension) on the right. Scheduled
 * tasks and Settings live in the history drawer. Mirrors the toolbar in
 * `ChatView.swift`.
 */
export function TopBar({
  connected,
  busy,
  name,
  avatar,
  onActivity,
  browser,
  unread,
  feedUnseen,
  signOutLabel,
  onHistory,
  onMain,
  onNewChat,
  onInbox,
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
  browser: BrowserLinkStatus | null;
  unread: number;
  /** Stories in the feed not seen yet. */
  feedUnseen: number;
  signOutLabel: string;
  onHistory: () => void;
  /** Opens the main chat; left out while it is the open one. */
  onMain?: () => void;
  onNewChat: () => void;
  onInbox: () => void;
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
  return (
    <header className="topbar">
      <div className="flex items-center gap-1">
        {icon(`History (${shortcutLabel("K")})`, <Clock />, onHistory)}
        {onMain && icon("Main chat", <Home />, onMain)}
        <button
          className="icon-btn avatar-btn"
          onClick={onActivity}
          aria-label={`${name}'s activity, ${assistantStatus(connected, busy)}`}
          title={`${name}: ${assistantStatus(connected, busy)}`}
        >
          <AssistantAvatar avatar={avatar} busy={busy} />
          <span className={`status ${connected ? "on" : "off"}`} />
        </button>
        {browser?.connected && (
          <span
            className="browser-linked"
            title={`Cot can use ${browser.name ?? "your browser"}`}
          >
            <Monitor size={12} />
            <span className="sr-only">
              Browser linked: {browser.name ?? "Chrome"}
            </span>
          </span>
        )}
      </div>
      {onFeed && <MainTabs page="chat" unseen={feedUnseen} onSwitch={onFeed} />}
      <div className="flex items-center gap-1">
        {icon(`New chat (${shortcutLabel("O", true)})`, <Plus />, onNewChat)}
        <ThemeToggle />
        <button
          className="icon-btn badge-host"
          onClick={onInbox}
          aria-label={unread > 0 ? `Inbox, ${unread} unread` : "Inbox"}
          title="Inbox"
        >
          <Mail />
          {unread > 0 && (
            <span className="badge">{unread > 99 ? "99+" : unread}</span>
          )}
        </button>
        {onSignOut && (
          <button
            className="icon-btn"
            onClick={onSignOut}
            aria-label="Sign out"
            title={signOutLabel}
          >
            <LogOut />
          </button>
        )}
      </div>
    </header>
  );
}
