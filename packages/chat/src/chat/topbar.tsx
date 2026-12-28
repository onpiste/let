import type { ReactNode } from "react";

import type { BrowserLinkStatus } from "@runlet/shared";

import { Clock, Home, LogOut, Mail, Monitor, Plus } from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import { MainTabs } from "./main-tabs";
import { shortcutLabel } from "./use-shortcuts";

/**
 * The chat page's top bar: history, the way back to the main chat (from
 * any other), connection and (while the extension is linked) the user's
 * browser on the left; the Chat / Feed tabs in the middle (web only: the
 * side panel has no feed); new chat,
 * theme, inbox (and sign-out in the extension) on the right. Scheduled
 * tasks and Settings live in the history drawer. Mirrors the toolbar in
 * `ChatView.swift`.
 */
export function TopBar({
  connected,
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
        <span
          className={`status ${connected ? "on" : "off"}`}
          title={connected ? "Connected" : "Reconnecting…"}
        />
        {browser?.connected && (
          <span
            className="browser-linked"
            title={`Runlet can use ${browser.name ?? "your browser"}`}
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
