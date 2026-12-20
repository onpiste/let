import { Fragment, useEffect, useState } from "react";

import {
  CHAT_GROUP_LABELS,
  CHAT_QUERY_LENGTH,
  groupChats,
  type ChatGroup,
  type ChatSummary
} from "@cot/shared";

import {
  Archive,
  Calendar,
  ChevronLeft,
  Compose,
  Gear,
  Search,
  X
} from "../components/icons";
import { api, type AgentHandle } from "../lib/assistant-rpc";
import { HistoryMore } from "./history-more";
import { HistoryRow } from "./history-row";
import type { RowAction } from "./history-row-menu";
import { HistorySelectBar } from "./history-select-bar";
import { useChatSearch } from "./use-chat-search";
import { useHistoryActions } from "./use-history-actions";

/**
 * Conversations in a drawer from the left: search them, open one, pin,
 * rename, archive, export or delete it (several at once in Select), or
 * start a new one. Pinned chats come first; archived ones wait in the
 * archive at the bottom. A chat whose reply is still running says so;
 * switching away never stops it. Scheduled tasks open from a row above the
 * chats, like the ChatGPT app's drawer; Settings sits at the foot.
 * Mirrors `HistoryView.swift`.
 */
export function HistoryPanel({
  agent,
  currentId,
  startSearching,
  onOpen,
  onNew,
  onTasks,
  onSettings,
  onClose
}: {
  agent: AgentHandle;
  /** The chat this page shows. */
  currentId: string | null;
  /** Open with the search box focused (⌘K). */
  startSearching: boolean;
  /** `query`: the search that found it, to find again in the chat. */
  onOpen: (id: string, query?: string) => void;
  onNew: () => void;
  onTasks: () => void;
  onSettings: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  // Search hides behind an icon until asked for, like `HistoryHeader.swift`.
  const [searchOpen, setSearchOpen] = useState(startSearching);
  const [archive, setArchive] = useState(false);
  /** The chats picked while selecting; null when not selecting. */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const list = useChatSearch(agent, query, archive);
  const { chats, pinned, error, setError, hasMore, more } = list;
  const searching = query.trim() !== "";
  // Closing plays the slide-out first; onClose unmounts the panel once the
  // drawer's animation ends.
  const [closing, setClosing] = useState(false);
  // Groups are dated from when the drawer opened; it reopens fresh.
  const [openedAt] = useState(() => Date.now());
  const close = () => setClosing(true);
  const actions = useHistoryActions({
    agent,
    currentId,
    lists: list,
    onOpen,
    setError
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setClosing(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Shows the chat at once; marking it as the one in use (which Telegram
  // follows) happens in the background, so the switch never waits on it.
  const open = (id: string) => {
    onOpen(id, searching ? query.trim() : undefined);
    close();
    api(agent)
      .openChat(id)
      .catch((e: unknown) =>
        console.warn(`Marking the open chat failed: ${String(e)}`)
      );
  };

  const act = (chat: ChatSummary, action: Exclude<RowAction, "rename">) => {
    switch (action) {
      case "pin":
        return void actions.pin(chat, !chat.pinned);
      case "archive":
        return void actions.archive([chat], !chat.archived);
      case "export":
        return actions.download(chat);
      case "delete":
        return actions.remove([chat]);
    }
  };

  const all = [...pinned, ...(chats ?? [])];
  const selected = all.filter((c) => picked?.has(c.id));
  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Search results stay in relevance order, without headers.
  // Rows outside a dated group show the full date (group null).
  type Section = {
    key: string;
    label: string | null;
    group: ChatGroup | null;
    chats: ChatSummary[];
  };
  const loose = (key: string, label: string | null, c: ChatSummary[]) => ({
    key,
    label,
    group: null,
    chats: c
  });
  const sections: Section[] = searching
    ? [loose("results", null, chats ?? [])]
    : [
        ...(pinned.length ? [loose("pinned", "Pinned", pinned)] : []),
        ...(archive
          ? [loose("archive", null, chats ?? [])]
          : groupChats(chats ?? [], openedAt).map(({ group, chats: c }) => ({
              key: group,
              label: CHAT_GROUP_LABELS[group],
              group,
              chats: c
            })))
      ];

  return (
    <>
      <button
        className={closing ? "history-backdrop closing" : "history-backdrop"}
        aria-label="Close history"
        tabIndex={-1}
        onClick={close}
      />
      <aside
        className={closing ? "history closing" : "history"}
        aria-label="Chat history"
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose();
        }}
      >
        {picked ? (
          <HistorySelectBar
            count={selected.length}
            archive={archive}
            onArchive={() => {
              void actions.archive(selected, !archive);
              setPicked(null);
            }}
            onDelete={() => {
              actions.remove(selected);
              setPicked(null);
            }}
            onCancel={() => setPicked(null)}
          />
        ) : (
          <div className="history-head">
            {archive && (
              <button
                className="icon-btn"
                aria-label="Back to chats"
                onClick={() => setArchive(false)}
              >
                <ChevronLeft />
              </button>
            )}
            <strong>{archive ? "Archive" : "History"}</strong>
            <button
              className="link-btn"
              disabled={all.length === 0}
              onClick={() => setPicked(new Set())}
            >
              Select
            </button>
            <button
              className="icon-btn"
              aria-label="New chat"
              title="New chat"
              onClick={() => {
                onNew();
                close();
              }}
            >
              <Compose />
            </button>
            {!searchOpen && (
              <button
                className="icon-btn"
                onClick={() => setSearchOpen(true)}
                aria-label="Search chats"
              >
                <Search />
              </button>
            )}
            <button className="icon-btn" onClick={close} aria-label="Close">
              <X />
            </button>
          </div>
        )}
        {searchOpen && (
          <div className="history-search-row">
            <input
              className="history-search"
              type="search"
              placeholder="Search chats"
              aria-label="Search chats"
              maxLength={CHAT_QUERY_LENGTH}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- opened on request
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              className="icon-btn"
              aria-label="Cancel search"
              onClick={() => {
                setQuery("");
                setSearchOpen(false);
              }}
            >
              <X />
            </button>
          </div>
        )}
        {!archive && !searching && !picked && (
          <button
            className="history-nav"
            onClick={() => {
              onTasks();
              close();
            }}
          >
            <Calendar /> Scheduled tasks
          </button>
        )}
        {error && <p className="error">{error}</p>}
        {chats?.length === 0 && pinned.length === 0 && (
          <p className="muted">
            {searching
              ? "No matching chats."
              : archive
                ? "Nothing archived."
                : "No conversations yet."}
          </p>
        )}
        {!chats && !error && <p className="muted">Loading…</p>}
        <ul>
          {sections.map(({ key, label, group, chats: rows }) => (
            <Fragment key={key}>
              {label && (
                <li className="history-group" aria-hidden="true">
                  {label}
                </li>
              )}
              {rows.map((chat) => (
                <HistoryRow
                  key={chat.id}
                  chat={chat}
                  group={group}
                  current={chat.id === currentId}
                  selected={picked ? picked.has(chat.id) : undefined}
                  onOpen={() => open(chat.id)}
                  onToggle={() => toggle(chat.id)}
                  onAction={(action) => {
                    if (action !== "rename") act(chat, action);
                  }}
                  onRename={(title) => void actions.rename(chat, title)}
                />
              ))}
            </Fragment>
          ))}
          {hasMore && <HistoryMore onMore={more} />}
        </ul>
        {!archive && !searching && !picked && (
          <button
            className="history-archive-link"
            onClick={() => setArchive(true)}
          >
            <Archive /> Archived chats
          </button>
        )}
        {actions.undo && (
          <output className="history-undo">
            <span>{actions.undo.text}</span>
            <button className="link-btn" onClick={actions.undoDelete}>
              Undo
            </button>
          </output>
        )}
        <footer className="history-foot">
          <button
            className="history-nav"
            onClick={() => {
              onSettings();
              close();
            }}
          >
            <Gear /> Settings
          </button>
        </footer>
      </aside>
    </>
  );
}
