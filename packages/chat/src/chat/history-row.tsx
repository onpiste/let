import { useCallback, useRef, useState } from "react";

import type { ChatGroup, ChatSummary } from "@cot/shared";

import { Archive, More } from "../components/icons";
import { HistoryRowMenu } from "./history-row-menu";
import { formatTime } from "./time-divider";

/**
 * The time beside a title. Its group header already names the day, so today
 * and yesterday show the time, the past week the weekday, older the date.
 * Search results have no headers and show both.
 */
function rowTime(at: number, group: ChatGroup | null) {
  const date = new Date(at);
  if (group === null) return formatTime(at);
  if (group === "today" || group === "yesterday") {
    return date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });
  }
  if (group === "week") {
    return date.toLocaleDateString(undefined, { weekday: "short" });
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year:
      date.getFullYear() === new Date().getFullYear() ? undefined : "numeric"
  });
}

/**
 * One chat in the history drawer: title and time on one line, a search
 * snippet below, an archive button that archives it in one click, and a
 * "⋯" menu for Rename, Archive and Delete, also opened by a long press or
 * right-click. With a mouse the two buttons
 * replace the time on hover; on touch they always show. The chat scheduled
 * tasks run in has a ⏰ before its title. Mirrors the row in
 * `HistoryView.swift`, whose swipe actions hold the same three.
 */
export function HistoryRow({
  chat,
  group,
  current,
  onOpen,
  onRename,
  onArchive,
  onDelete
}: {
  chat: ChatSummary;
  /** Null while searching: results aren't grouped. */
  group: ChatGroup | null;
  current: boolean;
  onOpen: () => void;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // Stable, so the open menu's listeners aren't re-added on every render.
  const close = useCallback(() => setAnchor(null), []);
  const moreRef = useRef<HTMLButtonElement>(null);

  return (
    <li
      className={[current && "on", anchor && "menu-open"]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        className="history-item"
        aria-current={current ? "page" : undefined}
        onClick={onOpen}
        // Long press on touch, right-click with a mouse: the "⋯" menu, like
        // the row's context menu in HistoryView.swift.
        onContextMenu={(e) => {
          e.preventDefault();
          if (moreRef.current) setAnchor(moreRef.current);
        }}
      >
        <span className="history-line">
          {/* Where scheduled tasks run, apart from the user's chats. */}
          <span className="history-title">
            {chat.tasks && "⏰ "}
            {chat.title}
          </span>
          <small className="history-time">
            {chat.running ? (
              <b className="running">Answering…</b>
            ) : (
              rowTime(Date.parse(chat.updatedAt), group)
            )}
          </small>
        </span>
        {chat.snippet && <em>{chat.snippet}</em>}
      </button>
      <span className="history-actions">
        <button
          className="icon-btn history-action-btn"
          aria-label={`Archive ${chat.title}`}
          title="Archive"
          onClick={onArchive}
        >
          <Archive />
        </button>
        <button
          ref={moreRef}
          className="icon-btn history-action-btn"
          aria-label={`More for ${chat.title}`}
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        >
          <More />
        </button>
      </span>
      {anchor && (
        <HistoryRowMenu
          anchor={anchor}
          onClose={close}
          onRename={() => {
            close();
            onRename();
          }}
          onArchive={() => {
            close();
            onArchive();
          }}
          onDelete={() => {
            close();
            onDelete();
          }}
        />
      )}
    </li>
  );
}
