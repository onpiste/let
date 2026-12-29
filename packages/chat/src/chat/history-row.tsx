import { useCallback, useState } from "react";

import {
  CHAT_TITLE_LENGTH,
  type ChatGroup,
  type ChatSummary
} from "@cot/shared";

import { Calendar, Home, More, Pin } from "../components/icons";
import { HistoryRowMenu, type RowAction } from "./history-row-menu";
import { formatTime } from "./time-divider";

/**
 * The time beside a title. Its group header already names the day, so today
 * and yesterday show the time, the past week the weekday, older the date.
 * Search results have no headers and show both.
 */
export function rowTime(at: number, group: ChatGroup | null) {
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
 * snippet below, and a "⋯" menu (pin, rename, archive, export, delete).
 * With a mouse the "⋯" replaces the time on hover; on touch it always
 * shows. Rename edits the title in place. While selecting, a checkbox
 * takes the place of opening. The chat scheduled tasks run in has a
 * calendar icon
 * before its title, the main chat a house, a pinned one a pin. A reply that came while the chat
 * wasn't open puts a dot before the title and makes it bold. Mirrors the row in
 * `HistoryView.swift`, whose swipe actions and menu hold the same.
 */
export function HistoryRow({
  chat,
  group,
  current,
  selected,
  onOpen,
  onToggle,
  onAction,
  onRename
}: {
  chat: ChatSummary;
  /** Null while searching: results aren't grouped. */
  group: ChatGroup | null;
  current: boolean;
  /** Set while selecting: whether this row is checked. */
  selected?: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onAction: (action: RowAction) => void;
  onRename: (title: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [renaming, setRenaming] = useState(false);
  // Stable, so the open menu's listeners aren't re-added on every render.
  const close = useCallback(() => setAnchor(null), []);
  const selecting = selected !== undefined;
  const unread = chat.unread === true && !current && !chat.running;

  if (renaming) {
    return (
      <li className="on">
        <input
          className="history-rename"
          aria-label="Chat title"
          defaultValue={chat.title}
          maxLength={CHAT_TITLE_LENGTH}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the user asked to rename
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => {
            setRenaming(false);
            onRename(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              // Keeps the drawer open; the title stays as it was.
              e.stopPropagation();
              e.currentTarget.value = chat.title;
              e.currentTarget.blur();
            }
          }}
        />
      </li>
    );
  }

  return (
    <li
      className={[
        current && "on",
        anchor && "menu-open",
        selected && "picked",
        unread && "unread"
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        className="history-item"
        aria-current={current ? "page" : undefined}
        aria-pressed={selecting ? selected : undefined}
        onClick={selecting ? onToggle : onOpen}
      >
        <span className="history-line">
          {selecting && (
            <input
              type="checkbox"
              className="history-check"
              checked={selected}
              readOnly
              tabIndex={-1}
              aria-hidden="true"
            />
          )}
          {unread && <span className="history-unread" aria-label="Unread" />}
          {/* Where scheduled tasks run, apart from the user's chats. */}
          <span className="history-title">
            {chat.tasks && (
              <span className="history-pin" aria-label="Scheduled tasks">
                <Calendar size={12} />
              </span>
            )}
            {chat.main && (
              <span className="history-pin">
                <Home size={12} />
              </span>
            )}
            {chat.pinned && !chat.main && (
              <span className="history-pin" aria-label="Pinned">
                <Pin size={12} />
              </span>
            )}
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
      {!selecting && (
        <button
          className="icon-btn history-menu-btn"
          aria-label={`More for ${chat.title}`}
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        >
          <More />
        </button>
      )}
      {anchor && (
        <HistoryRowMenu
          anchor={anchor}
          main={chat.main === true}
          pinned={chat.pinned === true}
          archived={chat.archived}
          onClose={close}
          onAction={(action) => {
            close();
            if (action === "rename") setRenaming(true);
            else onAction(action);
          }}
        />
      )}
    </li>
  );
}
