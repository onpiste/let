import { useEffect, useRef } from "react";

import { generalSettingsStore } from "@cot/extension-storage";

/** A page summarized this recently isn't summarized again (as onpiste did). */
const REPEAT_AFTER_MS = 30 * 60 * 1000;

/**
 * Auto-summary (options page → General): when the panel opens, and when
 * the user switches tabs or the tab finishes loading a page, summarize it
 * in the open chat with `summarize` (a page question, see use-page-ask.ts).
 */
export function useAutoSummary(
  signedIn: boolean,
  summarize: (tab: chrome.tabs.Tab) => void
) {
  // The listeners stay put while `summarize` changes with the picked tabs.
  const run = useRef(summarize);
  run.current = summarize;

  useEffect(() => {
    if (!signedIn) return;
    const summarized = new Map<string, number>();
    let windowId: number | undefined;

    const check = async (tab?: chrome.tabs.Tab) => {
      const settings = await generalSettingsStore.getSettings();
      if (!settings.enableAutoSummary) return;
      const [active] = tab
        ? [tab]
        : await chrome.tabs.query({ active: true, windowId });
      const url = active?.url;
      if (!url || !/^https?:/.test(url) || active.status !== "complete") return;
      const last = summarized.get(url);
      if (last !== undefined && Date.now() - last < REPEAT_AFTER_MS) return;
      summarized.set(url, Date.now());
      run.current(active);
    };

    const onActivated = (info: chrome.tabs.TabActiveInfo) => {
      if (info.windowId === windowId) void check();
    };
    const onUpdated = (
      _id: number,
      change: chrome.tabs.TabChangeInfo,
      tab: chrome.tabs.Tab
    ) => {
      if (
        change.status === "complete" &&
        tab.active &&
        tab.windowId === windowId
      )
        void check(tab);
    };

    void chrome.windows.getCurrent().then((w) => {
      windowId = w.id;
      void check();
    });
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [signedIn]);
}
