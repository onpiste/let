import { useEffect, useRef } from "react";

import { generalSettingsStore } from "@runlet/extension-storage";

import { pageKey } from "./page-chats";

/** Quiet time after a tab changes before its page is read (as onpiste). */
const SETTLE_MS = 1000;

/**
 * Auto-summary (options page → General), onpiste's behavior: when the
 * panel opens, the user switches tabs, or the tab goes to another page
 * (a load or a single-page app's URL change), `showPage` turns the chat
 * to that page: its earlier summary's chat, or a new summary in a new
 * chat (use-page-ask.ts). Reloading the same page does nothing.
 */
export function useAutoSummary(
  signedIn: boolean,
  showPage: (tab: chrome.tabs.Tab) => void
) {
  // The listeners stay put while `showPage` changes.
  const run = useRef(showPage);
  run.current = showPage;

  useEffect(() => {
    if (!signedIn) return;
    let windowId: number | undefined;
    let lastPage: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      const settings = await generalSettingsStore.getSettings();
      if (!settings.enableAutoSummary) return;
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      const url = tab?.url;
      // Still loading: its "complete" update checks again.
      if (!url || !/^https?:/.test(url) || tab.status !== "complete") return;
      const page = pageKey(url);
      if (page === lastPage) return;
      lastPage = page;
      run.current(tab);
    };

    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void check(), SETTLE_MS);
    };
    const onActivated = (info: chrome.tabs.TabActiveInfo) => {
      if (info.windowId === windowId) later();
    };
    const onUpdated = (
      _id: number,
      change: chrome.tabs.TabChangeInfo,
      tab: chrome.tabs.Tab
    ) => {
      if (!tab.active || tab.windowId !== windowId) return;
      if (change.url !== undefined || change.status === "complete") later();
    };
    // Turning the setting on applies to the page in front at once.
    let enabled: boolean | undefined;
    const onSettings = async () => {
      const on = (await generalSettingsStore.getSettings()).enableAutoSummary;
      if (on && enabled === false) {
        lastPage = null;
        later();
      }
      enabled = on;
    };
    void onSettings();
    const unsubscribe = generalSettingsStore.subscribe(() => void onSettings());

    void chrome.windows.getCurrent().then((w) => {
      windowId = w.id;
      void check();
    });
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [signedIn]);
}
