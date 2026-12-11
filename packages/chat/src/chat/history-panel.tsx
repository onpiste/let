import { Fragment, useEffect, useState } from "react";

import {
  CHAT_GROUP_LABELS,
  CHAT_QUERY_LENGTH,
  CHAT_TITLE_LENGTH,
  groupChats
} from "@cot/shared";

import { Archive, Compose, Search, X } from "../components/icons";
import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";
import { HistoryMore } from "./history-more";
import { HistoryRow } from "./history-row";
import { useChatSearch } from "./use-chat-search";

/**
 * Conversations in a drawer from the left: search them, open, rename,
 * archive or delete one, or start a new one. The box in the header swaps
 * the list for the archived chats and back. A chat whose reply is still running says so;
 * switching away never stops it. Mirrors `HistoryView.swift`.
 */
export function HistoryPanel({
  agent,
  currentId,
  onOpen,
  onNew,
  onClose
}: {
  agent: AgentHandle;
  /** The chat this page shows. */
  currentId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  // Search hides behind an icon until asked for, like `HistoryHeader.swift`.
  const [searchOpen, setSearchOpen] = useState(false);
  const [archived, setArchived] = useState(false);
  const { chats, setChats, error, setError, hasMore, more } = useChatSearch(
    agent,
    query,
    archived
  );
  const searching = query.trim() !== "";
  // Closing plays the slide-out first; onClose unmounts the panel once the
  // drawer's animation ends.
  const [closing, setClosing] = useState(false);
  // Groups are dated from when the drawer opened; it reopens fresh.
  const [openedAt] = useState(() => Date.now());
  const close = () => setClosing(true);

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
    onOpen(id);
    close();
    api(agent)
      .openChat(id)
      .catch((e: unknown) =>
        console.warn(`Marking the open chat failed: ${String(e)}`)
      );
  };

  const remove = async (id: string) => {
    try {
      await api(agent).deleteChat(id);
      setChats((old) => old?.filter((c) => c.id !== id) ?? null);
      // The open chat is gone: show the one the server picks next.
      if (id === currentId) {
        onOpen(await api(agent).currentChat());
      }
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Out of the list it is in; search shows both, so it stays there, flipped.
  const archive = async (id: string, value: boolean) => {
    try {
      await api(agent).archiveChat(id, value);
      setChats(
        (old) =>
          (searching
            ? old?.map((c) => (c.id === id ? { ...c, archived: value } : c))
            : old?.filter((c) => c.id !== id)) ?? null
      );
      setError(null);
      // The server moved on from it: show the chat it picks next.
      if (value && id === currentId) onOpen(await api(agent).currentChat());
    } catch (e) {
      setError(errorText(e));
    }
  };

  const rename = async (id: string, current: string) => {
    const title = prompt("Rename conversation", current)?.trim();
    if (!title || title === current) return;
    if (title.length > CHAT_TITLE_LENGTH) {
      setError(`Keep the title under ${CHAT_TITLE_LENGTH} characters.`);
      return;
    }
    try {
      await api(agent).renameChat(id, title);
      setChats(
        (old) => old?.map((c) => (c.id === id ? { ...c, title } : c)) ?? null
      );
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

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
        <div className="history-head">
          <strong>{archived ? "Archived" : "History"}</strong>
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
          <button
            className={archived ? "icon-btn on" : "icon-btn"}
            aria-label="Archived chats"
            aria-pressed={archived}
            title={archived ? "Back to history" : "Archived chats"}
            onClick={() => setArchived(!archived)}
          >
            <Archive />
          </button>
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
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
        {error && <p className="error">{error}</p>}
        {chats?.length === 0 && (
          <p className="muted">
            {searching
              ? "No matching chats."
              : archived
                ? "Nothing archived."
                : "No conversations yet."}
          </p>
        )}
        {!chats && !error && <p className="muted">Loading…</p>}
        <ul>
          {/* Search results stay in relevance order, without headers. */}
          {(searching
            ? [{ group: null, chats: chats ?? [] }]
            : groupChats(chats ?? [], openedAt)
          ).map(({ group, chats: rows }) => (
            <Fragment key={group ?? "results"}>
              {group && (
                <li className="history-group" aria-hidden="true">
                  {CHAT_GROUP_LABELS[group]}
                </li>
              )}
              {rows.map((chat) => (
                <HistoryRow
                  key={chat.id}
                  chat={chat}
                  group={group}
                  current={chat.id === currentId}
                  onOpen={() => open(chat.id)}
                  onRename={() => void rename(chat.id, chat.title)}
                  onArchive={() => void archive(chat.id, !chat.archived)}
                  onDelete={() => {
                    if (confirm("Delete this conversation?")) {
                      void remove(chat.id);
                    }
                  }}
                />
              ))}
            </Fragment>
          ))}
          {hasMore && <HistoryMore onMore={more} />}
        </ul>
      </aside>
    </>
  );
}
