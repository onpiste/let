import type { UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useState } from "react";

import { assistantText, userContent } from "./message-text";
import { messageAnchor } from "./reply-quote";

/** The words a message is found by: what it says and its files' names. */
function searchable(m: UIMessage) {
  if (m.role !== "user") return assistantText(m);
  const { text, files } = userContent(m);
  return [text, ...files.map((f) => f.name)].join("\n");
}

/**
 * Find in the open chat: the messages containing `query`, the current one
 * scrolled into view, and every occurrence highlighted where the browser
 * can (CSS Custom Highlight API). Mirrors `ChatStore+Find.swift`.
 */
export function useFind(
  messages: UIMessage[],
  /** Each new object opens the bar, with `query` in it. */
  request: { query: string } | null
) {
  const [open, setOpen] = useState(request !== null);
  const [query, setQueryState] = useState(request?.query ?? "");
  // Counted from the newest match: a chat is read from the bottom, and a
  // reply arriving meanwhile doesn't move the current match.
  const [fromEnd, setFromEnd] = useState(0);
  const setQuery = useCallback((next: string) => {
    setQueryState(next);
    setFromEnd(0);
  }, []);
  // Taken up while rendering, so the bar never shows the old words first.
  const [taken, setTaken] = useState(request);
  if (request !== taken) {
    setTaken(request);
    if (request) {
      setOpen(true);
      setQuery(request.query);
    }
  }
  const needle = query.trim().toLowerCase();

  const matches = useMemo(
    () =>
      needle && open
        ? messages
            .filter((m) => searchable(m).toLowerCase().includes(needle))
            .map((m) => m.id)
        : [],
    [messages, needle, open]
  );
  const index = Math.max(0, matches.length - 1 - fromEnd);
  const current = matches[index] ?? null;

  useEffect(() => {
    if (!current) return;
    document
      .getElementById(messageAnchor(current))
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [current]);

  useEffect(() => highlight(open ? needle : ""), [needle, open, messages]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, [setQuery]);

  const step = (delta: number) => {
    const n = matches.length;
    if (n === 0) return;
    const next = (index + delta + n) % n;
    setFromEnd(n - 1 - next);
  };

  return {
    open,
    query,
    setQuery,
    count: matches.length,
    position: matches.length ? index + 1 : 0,
    current,
    step,
    close
  };
}

/** Marks every occurrence of `needle` in the transcript; "" clears them. */
function highlight(needle: string) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.delete("find");
  const root = document.querySelector(".messages");
  if (!needle || !root) return;
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.toLowerCase() ?? "";
    for (let at = text.indexOf(needle); at >= 0; ) {
      const range = new Range();
      range.setStart(node, at);
      range.setEnd(node, at + needle.length);
      ranges.push(range);
      at = text.indexOf(needle, at + needle.length);
    }
  }
  CSS.highlights.set("find", new Highlight(...ranges));
}
