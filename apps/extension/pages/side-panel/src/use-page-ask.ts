import { useCallback, useEffect, useRef, useState } from "react";

import type { OutgoingMessage } from "@runlet/chat/lib/host";
import type { GeneralCustomCommand } from "@runlet/extension-storage";
import { generalSettingsStore } from "@runlet/extension-storage";

import { chatForPage, pageKey, rememberPageChat } from "./page-chats";
import {
  activeTab,
  enabledSnippets,
  expandTyped,
  pageMessage,
  summaryPrompt
} from "./page-source";

/** Ask mode stays on or off across panel openings. */
const ASK_MODE_KEY = "cot-ask-mode";

/** A tab added to the question besides the one in front. */
export type PickedTab = { id: number; title: string };

type Parts = OutgoingMessage["parts"];

function lastText(parts: Parts) {
  const last = parts[parts.length - 1];
  return last?.type === "text" ? last.text : "";
}

/**
 * onpiste's Ask mode on Runlet. A page question carries the pages' text and
 * Runlet answers from it in one reply, with no tools (pageAskOf in
 * @runlet/shared). Summaries and snippets always ask about the page; typed
 * messages do while Ask mode is on, or when they start with a snippet's
 * `@command`. Otherwise a message is an ordinary Runlet turn.
 */
export function usePageAsk() {
  const [askMode, setAskModeState] = useState(false);
  const [picked, setPicked] = useState<PickedTab[]>([]);
  const [snippets, setSnippets] = useState<GeneralCustomCommand[]>([]);
  const [reading, setReading] = useState(false);
  const [outgoing, setOutgoing] = useState<OutgoingMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openChat, setOpenChat] = useState<{ id: string } | null>(null);
  // Auto-summaries, by the page each one is about.
  const summaryPage = useRef(new WeakMap<OutgoingMessage, string>());
  // The page auto-summary last turned to; a slower one before it gives way.
  const shownPage = useRef<string | null>(null);
  const outgoingRef = useRef(outgoing);
  outgoingRef.current = outgoing;

  useEffect(() => {
    void chrome.storage.local
      .get(ASK_MODE_KEY)
      .then((v) => setAskModeState(v[ASK_MODE_KEY] === true));
    const load = () => void enabledSnippets().then(setSnippets);
    load();
    return generalSettingsStore.subscribe(load);
  }, []);

  const setAskMode = useCallback((on: boolean) => {
    setAskModeState(on);
    if (!on) setPicked([]);
    void chrome.storage.local.set({ [ASK_MODE_KEY]: on });
  }, []);

  /** The tabs a question is about: the one in front, then the picked ones. */
  const tabIds = useCallback(
    async (tab?: chrome.tabs.Tab) => {
      const front = tab ?? (await activeTab());
      const ids = front.id === undefined ? [] : [front.id];
      for (const p of picked) if (!ids.includes(p.id)) ids.push(p.id);
      return { front, ids };
    },
    [picked]
  );

  /** Reads the pages; errors show in the page bar and are rethrown. */
  const build = useCallback(async (ids: number[], parts: Parts) => {
    setReading(true);
    setError(null);
    try {
      return await pageMessage(ids, parts);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    } finally {
      setReading(false);
    }
  }, []);

  const sendAbout = useCallback(
    async (
      prompt: (front: chrome.tabs.Tab) => Promise<string>,
      tab?: chrome.tabs.Tab
    ) => {
      const { front, ids } = await tabIds(tab);
      const text = await prompt(front);
      setOutgoing(await build(ids, [{ type: "text", text }]));
    },
    [tabIds, build]
  );

  const report = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
  }, []);

  /**
   * Summarizes the tab in front (or `tab`, for auto-summary); `extra` is
   * what the user added after /summarize.
   */
  const summarize = useCallback(
    (tab?: chrome.tabs.Tab, extra = "") =>
      void sendAbout(async (front) => {
        const prompt = await summaryPrompt(front.url);
        return extra ? `${prompt}\n\n${extra}` : prompt;
      }, tab).catch(report),
    [sendAbout, report]
  );

  /** One question about the page, whether or not Ask mode is on. */
  const askOnce = useCallback(
    (question: string) =>
      void sendAbout(() => Promise.resolve(question)).catch(report),
    [sendAbout, report]
  );

  const runSnippet = useCallback(
    (snippet: GeneralCustomCommand, input = "") =>
      void sendAbout((front) =>
        Promise.resolve(
          expandTyped(`${snippet.command} ${input}`, [snippet], front) ?? ""
        )
      ).catch(report),
    [sendAbout, report]
  );

  /**
   * Auto-summary turning to a page: reopens the chat that summarized it,
   * or summarizes it (that tab alone) in a new chat.
   */
  const showPage = useCallback(
    async (tab: chrome.tabs.Tab) => {
      if (tab.id === undefined || !tab.url) return;
      const page = pageKey(tab.url);
      shownPage.current = page;
      const chat = await chatForPage(page);
      if (shownPage.current !== page) return;
      if (chat) {
        setOpenChat({ id: chat });
        return;
      }
      const text = await summaryPrompt(tab.url);
      const message = await build([tab.id], [{ type: "text", text }]);
      if (shownPage.current !== page) return;
      const out = { ...message, newChat: true };
      summaryPage.current.set(out, page);
      setOutgoing(out);
    },
    [build]
  );

  /** ChatHost.onOutgoingSent: remembers which chat an auto-summary went to. */
  const onOutgoingSent = useCallback((chatId: string) => {
    const sent = outgoingRef.current;
    const page = sent && summaryPage.current.get(sent);
    if (page) void rememberPageChat(page, chatId);
    setOutgoing(null);
  }, []);

  /** ChatHost.prepareSend: makes a typed message a page question when due. */
  const prepareSend = useCallback(
    async (message: OutgoingMessage): Promise<OutgoingMessage> => {
      const typed = lastText(message.parts);
      const isSnippet = /^@\S/.test(typed.trim());
      if (!askMode && !isSnippet) return message;
      const { front, ids } = await tabIds();
      const expanded = expandTyped(typed, snippets, front);
      if (!askMode && expanded === null) return message;
      const parts =
        expanded === null
          ? message.parts
          : [
              ...message.parts.slice(0, -1),
              { type: "text" as const, text: expanded }
            ];
      return build(ids, parts);
    },
    [askMode, snippets, tabIds, build]
  );

  return {
    askMode,
    setAskMode,
    picked,
    setPicked,
    snippets,
    reading,
    error,
    clearError: () => setError(null),
    summarize,
    askOnce,
    runSnippet,
    prepareSend,
    showPage: useCallback(
      (tab: chrome.tabs.Tab) => void showPage(tab).catch(report),
      [showPage, report]
    ),
    outgoing,
    onOutgoingSent,
    openChat
  };
}

export type PageAsk = ReturnType<typeof usePageAsk>;
