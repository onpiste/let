import { useEffect, useRef, useState } from "react";

import { CHAT_TITLE_LENGTH, type ChatSummary } from "@runlet/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";
import { exportChat } from "../lib/export-chat";

/** How long a delete can be undone before it reaches the server. */
const UNDO_MS = 5000;

type Lists = {
  chats: ChatSummary[] | null;
  pinned: ChatSummary[];
  setChats: (f: (old: ChatSummary[] | null) => ChatSummary[] | null) => void;
  setPinned: (f: (old: ChatSummary[]) => ChatSummary[]) => void;
};

const newestFirst = (a: ChatSummary, b: ChatSummary) =>
  b.updatedAt.localeCompare(a.updatedAt);

/**
 * What the history drawer does to chats: pin, archive, rename, export and
 * delete, one or several at a time. A delete leaves the list at once and
 * can be undone for a few seconds; it reaches the server after that, or
 * when the drawer closes. Mirrors `ChatStore+History.swift`.
 */
export function useHistoryActions({
  agent,
  currentId,
  lists,
  onOpen,
  setError
}: {
  agent: AgentHandle;
  currentId: string | null;
  lists: Lists;
  onOpen: (id: string) => void;
  setError: (error: string | null) => void;
}) {
  const rpc = api(agent);
  const [undo, setUndo] = useState<{ text: string; ids: string[] } | null>(
    null
  );
  /** Deletes waiting out their undo time, with what to put back. */
  const pending = useRef<{
    ids: string[];
    restore: () => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const drop = (ids: string[]) => {
    const gone = (c: ChatSummary) => !ids.includes(c.id);
    lists.setChats((old) => old?.filter(gone) ?? null);
    lists.setPinned((old) => old.filter(gone));
  };

  const commit = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => rpc.deleteChat(id)));
      // The open chat is gone: show the one the server picks next.
      if (currentId && ids.includes(currentId)) {
        onOpen(await rpc.currentChat());
      }
    } catch (e) {
      setError(errorText(e));
    }
  };

  const flush = () => {
    const waiting = pending.current;
    if (!waiting) return;
    clearTimeout(waiting.timer);
    pending.current = null;
    setUndo(null);
    void commit(waiting.ids);
  };

  // Closing the drawer doesn't cancel a delete.
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => flushRef.current(), []);

  const remove = (chats: ChatSummary[]) => {
    flush();
    const ids = chats.map((c) => c.id);
    const { chats: restoreChats, pinned: restorePinned } = lists;
    drop(ids);
    pending.current = {
      ids,
      restore: () => {
        lists.setChats(() => restoreChats);
        lists.setPinned(() => restorePinned);
      },
      timer: setTimeout(flush, UNDO_MS)
    };
    setUndo({
      text: ids.length === 1 ? "Chat deleted" : `${ids.length} chats deleted`,
      ids
    });
  };

  const undoDelete = () => {
    const waiting = pending.current;
    if (!waiting) return;
    clearTimeout(waiting.timer);
    pending.current = null;
    waiting.restore();
    setUndo(null);
  };

  const pin = async (chat: ChatSummary, pinned: boolean) => {
    try {
      await rpc.updateChat(chat.id, { pinned });
      drop([chat.id]);
      const moved = { ...chat, pinned };
      // oxlint-disable-next-line unicorn/no-array-sort -- a fresh copy; the lib has no toSorted
      if (pinned) lists.setPinned((old) => [...old, moved].sort(newestFirst));
      else
        lists.setChats((old) =>
          // oxlint-disable-next-line unicorn/no-array-sort -- a fresh copy; the lib has no toSorted
          old ? [...old, moved].sort(newestFirst) : old
        );
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  /** Archived chats leave the list; restored ones leave the archive. */
  const archive = async (chats: ChatSummary[], archived: boolean) => {
    try {
      await Promise.all(chats.map((c) => rpc.updateChat(c.id, { archived })));
      const ids = chats.map((c) => c.id);
      drop(ids);
      setError(null);
      // The server moved on from the open chat: show the one it picks next.
      if (archived && currentId && ids.includes(currentId)) {
        onOpen(await rpc.currentChat());
      }
    } catch (e) {
      setError(errorText(e));
    }
  };

  const rename = async (chat: ChatSummary, title: string) => {
    const clean = title.trim();
    if (!clean || clean === chat.title) return;
    if (clean.length > CHAT_TITLE_LENGTH) {
      setError(`Keep the title under ${CHAT_TITLE_LENGTH} characters.`);
      return;
    }
    try {
      await rpc.renameChat(chat.id, clean);
      const renamed = (c: ChatSummary) =>
        c.id === chat.id ? { ...c, title: clean } : c;
      lists.setChats((old) => old?.map(renamed) ?? null);
      lists.setPinned((old) => old.map(renamed));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const download = (chat: ChatSummary) =>
    void exportChat(chat.id, chat.title).catch((e: unknown) =>
      setError(errorText(e))
    );

  return { remove, undo, undoDelete, pin, archive, rename, download };
}
