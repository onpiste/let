/**
 * Service-worker entry: event wiring only. The connection lives in socket.ts
 * and the page commands in browser.ts. Keep this file to listeners.
 */

import browser from "webextension-polyfill";

import { addBookmark, listBookmarks, removeBookmark } from "./bookmarks";
import {
  listTables,
  loadMore,
  nextPage,
  paginationInfo,
  scrapeCurrentPage
} from "./browser";
import { ORIGIN_KEY, SESSION_KEY } from "./config";
import { ALARM, connect, isConnected, signIn, signOut } from "./socket";
import { summarizePage } from "./summarize";

browser.runtime.onInstalled.addListener(() => {
  void browser.alarms.create(ALARM, { periodInMinutes: 1 });
  void connect();
});
browser.runtime.onStartup.addListener(() => {
  void connect();
});
browser.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM && !isConnected()) void connect();
});
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[ORIGIN_KEY] || changes[SESSION_KEY]) void connect();
});
browser.runtime.onMessage.addListener(
  (message: unknown, _sender, sendResponse) => {
    if (
      typeof message !== "object" ||
      message === null ||
      !("type" in message)
    ) {
      sendResponse({ ok: false });
      return true;
    }
    const type = (message as { type?: unknown }).type;
    if (type === "cot.signin") {
      void signIn();
      sendResponse({ ok: true });
      return true;
    }
    if (type === "cot.signout") {
      void signOut();
      sendResponse({ ok: true });
      return true;
    }
    if (type === "cot.reconnect") {
      void connect();
      sendResponse({ ok: true });
      return true;
    }
    if (type === "cot.tables") {
      void listTables().then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.pagination") {
      void paginationInfo().then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.scrape") {
      const data = message as { tableIndex?: unknown };
      const tableIndex =
        typeof data.tableIndex === "number" ? data.tableIndex : undefined;
      void scrapeCurrentPage(tableIndex).then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.nextPage") {
      void nextPage().then(
        () => sendResponse({ ok: true }),
        (error: unknown) => sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.loadMore") {
      void loadMore().then(
        () => sendResponse({ ok: true }),
        (error: unknown) => sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.summarize") {
      void summarizePage().then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.bookmarks.list") {
      void listBookmarks().then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.bookmarks.add") {
      const data = message as { title?: unknown; content?: unknown };
      if (typeof data.title !== "string" || typeof data.content !== "string") {
        sendResponse({ error: "A bookmark needs a title and content." });
        return true;
      }
      void addBookmark(data.title, data.content).then(
        sendResponse,
        (error: unknown) => sendResponse({ error: String(error) })
      );
      return true;
    }
    if (type === "cot.bookmarks.remove") {
      const data = message as { id?: unknown };
      if (typeof data.id !== "string") {
        sendResponse({ error: "Missing bookmark id." });
        return true;
      }
      void removeBookmark(data.id).then(sendResponse, (error: unknown) =>
        sendResponse({ error: String(error) })
      );
      return true;
    }
    sendResponse({ ok: false });
    return true;
  }
);
type SidePanelApi = {
  setPanelBehavior(options: { openPanelOnActionClick: boolean }): Promise<void>;
};

type ActionApi = {
  onClicked: { addListener(listener: () => void): void };
};

// Chrome has a side panel; Firefox uses sidebar_action and has no sidePanel
// API, so its action button still opens the options page.
// The polyfill may not know `sidePanel`, so prefer Chrome's raw namespace.
const sidePanel =
  (globalThis as { chrome?: { sidePanel?: SidePanelApi } }).chrome?.sidePanel ??
  (browser as unknown as { sidePanel?: SidePanelApi }).sidePanel;
if (sidePanel) {
  void sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => undefined);
} else {
  // The polyfill does not wrap `action` either; use the raw namespace.
  const action =
    (
      globalThis as {
        browser?: { action?: ActionApi };
        chrome?: { action?: ActionApi };
      }
    ).browser?.action ??
    (globalThis as { chrome?: { action?: ActionApi } }).chrome?.action;
  action?.onClicked.addListener(() => {
    void browser.runtime.openOptionsPage();
  });
}

void connect();
