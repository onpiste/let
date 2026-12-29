import type { ReactNode } from "react";

import { Bubble, Calendar, Mail, Newspaper } from "../components/icons";
import type { TabCounts } from "../lib/tab-counts";

export type MainTab = "chat" | "feed" | "inbox" | "tasks";

const TABS: { id: MainTab; label: string; icon: ReactNode }[] = [
  { id: "chat", label: "Chat", icon: <Bubble size={18} /> },
  { id: "feed", label: "Feed", icon: <Newspaper size={18} /> },
  { id: "inbox", label: "Mail", icon: <Mail size={18} /> },
  { id: "tasks", label: "Tasks", icon: <Calendar size={18} /> }
];

/**
 * The switch between the app's main pages, at the foot of each; in the chat
 * it sits under the composer. A dot marks new stories in the feed, a number
 * unread mail. Mirrors `MainTabs.swift`.
 */
export function MainTabs({
  page,
  counts,
  onTab
}: {
  /** The page being shown. */
  page: MainTab;
  counts: TabCounts;
  onTab: (tab: MainTab) => void;
}) {
  const { unseen, unread } = counts;
  return (
    <nav className="main-tabs" aria-label="Main">
      {TABS.map(({ id, label, icon }) => {
        const dot = id === "feed" && page !== "feed" && unseen > 0;
        const badge = id === "inbox" && unread > 0;
        const news = dot
          ? `${label}, ${unseen} new`
          : badge
            ? `${label}, ${unread} unread`
            : undefined;
        return (
          <button
            key={id}
            type="button"
            className={id === page ? "on" : ""}
            aria-current={id === page ? "page" : undefined}
            aria-label={news}
            onClick={() => onTab(id)}
          >
            <span className="main-tab-icon">
              {icon}
              {dot && <span className="unseen" />}
              {badge && (
                <span className="badge">{unread > 99 ? "99+" : unread}</span>
              )}
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
}
