import { useCallback, useEffect, useRef, useState } from "react";

import { appendChats, type ChatPage, type ChatSummary } from "@runlet/shared";

import { api, type AgentHandle } from "../lib/assistant-rpc";
import { errorText } from "../lib/errors";

const DEBOUNCE_MS = 250;

/**
 * The history list for a search box: the newest chats (or archived ones)
 * while `query` is blank, a page at a time as `more` is called, with the
 * pinned ones apart; otherwise the server's matches once typing pauses. Mirrors `HistoryView.swift`'s
 * loading.
 */
export function useChatSearch(
  agent: AgentHandle,
  query: string,
  archived: boolean
) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [pinned, setPinned] = useState<ChatSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  /**
   * The cursor of the page after the ones shown, with the query it belongs
   * to: a cursor from before the query changed is no use.
   */
  const [paging, setPaging] = useState<{ query: string; next: string } | null>(
    null
  );
  const needle = query.trim();
  // Search covers both lists; paging belongs to the list shown.
  const key = needle || (archived ? "\0archived" : "");
  const next = paging?.query === key ? paging.next : null;
  const loading = useRef(false);
  // Bumped when the query changes, so a late page of the old list is dropped.
  const generation = useRef(0);

  useEffect(() => {
    const run = ++generation.current;
    loading.current = false;
    const timer = setTimeout(
      () => {
        const rpc = api(agent);
        const request = needle
          ? rpc
              .searchChats(needle)
              .then((list): ChatPage => ({ chats: list, next: null }))
          : rpc.listChatPage(null, archived);
        request
          .then((page) => {
            if (run !== generation.current) return;
            setChats(page.chats);
            setPinned(page.pinned ?? []);
            setPaging(page.next ? { query: key, next: page.next } : null);
            setError(null);
          })
          .catch((e: unknown) => {
            if (run === generation.current) setError(errorText(e));
          });
      },
      needle ? DEBOUNCE_MS : 0
    );
    return () => clearTimeout(timer);
  }, [agent, needle, archived, key]);

  /** Loads the next page, once at a time. */
  const more = useCallback(() => {
    if (!next || loading.current) return;
    const run = generation.current;
    loading.current = true;
    api(agent)
      .listChatPage(next, archived)
      .then((page) => {
        if (run !== generation.current) return;
        setChats((shown) => appendChats(shown ?? [], page.chats));
        setPaging(page.next ? { query: key, next: page.next } : null);
        setError(null);
      })
      .catch((e: unknown) => {
        if (run === generation.current) setError(errorText(e));
      })
      .finally(() => {
        if (run === generation.current) loading.current = false;
      });
  }, [agent, next, archived, key]);

  return {
    chats,
    setChats,
    pinned,
    setPinned,
    error,
    setError,
    hasMore: next !== null,
    more
  };
}
