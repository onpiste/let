import type { ReactNode } from "react";

import {
  Calendar,
  Clock,
  Gear,
  LogOut,
  Mail,
  Plus,
  Search
} from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import { shortcutLabel } from "./use-shortcuts";

/**
 * The chat page's top bar: history and connection on the left; new chat,
 * find in chat, theme, inbox, tasks, settings (and sign-out in the
 * extension) on the right. Mirrors the toolbar in `ChatView.swift`.
 */
export function TopBar({
  connected,
  unread,
  signOutLabel,
  onHistory,
  onNewChat,
  onFind,
  onInbox,
  onTasks,
  onSettings,
  onSignOut
}: {
  connected: boolean;
  unread: number;
  signOutLabel: string;
  onHistory: () => void;
  onNewChat: () => void;
  onFind: () => void;
  onInbox: () => void;
  onTasks: () => void;
  onSettings: () => void;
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
        <span
          className={`status ${connected ? "on" : "off"}`}
          title={connected ? "Connected" : "Reconnecting…"}
        />
      </div>
      <div className="flex items-center gap-1">
        {icon(`New chat (${shortcutLabel("O", true)})`, <Plus />, onNewChat)}
        {icon(`Find in chat (${shortcutLabel("F")})`, <Search />, onFind)}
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
        {icon("Tasks", <Calendar />, onTasks)}
        {icon("Settings", <Gear />, onSettings)}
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
