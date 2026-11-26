/** Page reads and table extraction, run in the active tab. */

import browser from "webextension-polyfill";

import type {
  BrowserMethod,
  BrowserPagination,
  BrowserTab,
  BrowserTableOption,
  PageText,
  ScrapeTable
} from "@cot/shared";

import { CommandError, isPageText, isScrapeTable } from "./protocol";

const MAX_TEXT = 100_000;

type ScriptingApi = {
  executeScript<TArgs extends unknown[], TResult>(options: {
    target: { tabId: number };
    func: (...args: TArgs) => TResult;
    args?: TArgs;
  }): Promise<Array<{ result?: TResult }>>;
};

/**
 * `webextension-polyfill` does not wrap the MV3 `scripting` API, so use the
 * browser's own namespace. Chrome has `chrome.scripting`; Firefox has
 * `browser.scripting`.
 */
function scriptingApi(): ScriptingApi {
  const api =
    (
      globalThis as {
        browser?: { scripting?: ScriptingApi };
        chrome?: { scripting?: ScriptingApi };
      }
    ).browser?.scripting ??
    (globalThis as { chrome?: { scripting?: ScriptingApi } }).chrome?.scripting;
  if (!api) {
    throw new CommandError(
      "unsupported",
      "This browser does not expose the scripting API."
    );
  }
  return api;
}

async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) {
    throw new CommandError("bad_request", "There is no active tab.");
  }
  return { tab, tabId: tab.id };
}

async function tabs(): Promise<BrowserTab[]> {
  const open = await browser.tabs.query({});
  const result: BrowserTab[] = [];
  for (const tab of open) {
    const id = tab.id;
    const windowId = tab.windowId;
    if (id === undefined || windowId === undefined) continue;
    result.push({
      id,
      windowId,
      title: tab.title ?? "",
      url: tab.url ?? "",
      active: tab.active
    });
  }
  return result;
}

export async function readPage(): Promise<PageText> {
  const { tabId } = await activeTab();
  const [injected] = await scriptingApi().executeScript({
    target: { tabId },
    func: () => ({
      url: location.href,
      title: document.title,
      text: (document.body?.innerText ?? "").slice(0, 100_000)
    })
  });
  const page = injected?.result;
  if (!isPageText(page)) {
    throw new CommandError("failed", "The page did not return any text.");
  }
  return { ...page, text: page.text.slice(0, MAX_TEXT) };
}

async function scrapePage(
  tableIndex: number | undefined,
  maxRows: number
): Promise<ScrapeTable> {
  const { tabId } = await activeTab();
  const [injected] = await scriptingApi().executeScript({
    target: { tabId },
    args: [{ tableIndex, maxRows }],
    func: (options: { tableIndex?: number; maxRows: number }) => {
      const tables = Array.from(document.querySelectorAll("table"));
      if (tables.length === 0) return null;
      const rowsOf = (table: HTMLTableElement) =>
        Array.from(table.rows).map((row) =>
          Array.from(row.cells).map((cell) => (cell.innerText || "").trim())
        );
      const all = tables.map(rowsOf);
      let index = 0;
      if (options.tableIndex !== undefined && options.tableIndex < all.length) {
        index = options.tableIndex;
      } else {
        let best = -1;
        all.forEach((rows, i) => {
          const cells = rows.reduce((count, row) => count + row.length, 0);
          if (cells > best) {
            best = cells;
            index = i;
          }
        });
      }
      const rows = all[index] ?? [];
      const fields = rows[0] ?? [];
      const data = rows.slice(1, 1 + options.maxRows);
      return {
        url: location.href,
        title: document.title,
        tableIndex: index,
        tableCount: tables.length,
        fields,
        rows: data,
        totalRows: Math.max(0, rows.length - 1)
      };
    }
  });
  const table = injected?.result;
  if (!isScrapeTable(table)) {
    throw new CommandError("failed", "No table was found on this page.");
  }
  return table;
}

export async function scrapeCurrentPage(
  tableIndex?: number
): Promise<ScrapeTable> {
  return await scrapePage(tableIndex, 200);
}

/** All table candidates on the active page, for the scraper's picker. */
export async function listTables(): Promise<BrowserTableOption[]> {
  const { tabId } = await activeTab();
  const [injected] = await scriptingApi().executeScript({
    target: { tabId },
    func: () =>
      Array.from(document.querySelectorAll("table")).map((table, index) => {
        let columns = 0;
        for (const row of Array.from(table.rows)) {
          columns = Math.max(columns, row.cells.length);
        }
        return {
          index,
          label:
            table.caption?.innerText.trim() ||
            table.getAttribute("aria-label") ||
            "",
          rows: table.rows.length,
          columns
        };
      })
  });
  const tables = injected?.result;
  // Trust boundary: the page function above produced this shape.
  if (!Array.isArray(tables)) return [];
  return tables;
}

/** Whether the page has a next-page control or needs scrolling. */
export async function paginationInfo(): Promise<BrowserPagination> {
  const { tabId } = await activeTab();
  const [injected] = await scriptingApi().executeScript({
    target: { tabId },
    func: () => {
      const visible = (element: HTMLElement) => element.offsetParent !== null;
      const labelOf = (element: HTMLElement) =>
        `${element.innerText} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""}`
          .replace(/\s+/g, " ")
          .trim();
      const exact = /^(next|next page|load more|下一页|下一頁|次へ|다음|›|»)$/i;
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>(
          'a[rel="next"], button, a, [role="button"]'
        )
      );
      const next = controls.find(
        (element) =>
          visible(element) &&
          !element.hasAttribute("disabled") &&
          (element.getAttribute("rel") === "next" ||
            exact.test(labelOf(element)))
      );
      if (next) return { kind: "next" as const, label: labelOf(next) };
      return document.documentElement.scrollHeight > window.innerHeight + 200
        ? { kind: "scroll" as const }
        : { kind: "none" as const };
    }
  });
  const info = injected?.result;
  if (!info || typeof info !== "object" || !("kind" in info)) {
    return { kind: "none" };
  }
  return info;
}

/** Click the page's next control and give the page time to update. */
export async function nextPage() {
  const { tabId } = await activeTab();
  const [injected] = await scriptingApi().executeScript({
    target: { tabId },
    func: () => {
      const visible = (element: HTMLElement) => element.offsetParent !== null;
      const labelOf = (element: HTMLElement) =>
        `${element.innerText} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""}`
          .replace(/\s+/g, " ")
          .trim();
      const exact = /^(next|next page|load more|下一页|下一頁|次へ|다음|›|»)$/i;
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>(
          'a[rel="next"], button, a, [role="button"]'
        )
      );
      const next = controls.find(
        (element) =>
          visible(element) &&
          !element.hasAttribute("disabled") &&
          (element.getAttribute("rel") === "next" ||
            exact.test(labelOf(element)))
      );
      if (!next) return false;
      next.click();
      return true;
    }
  });
  if (injected?.result !== true) {
    throw new CommandError(
      "bad_request",
      "No next-page control was found on this page."
    );
  }
  await sleep(1_200);
}

/** Scroll to the bottom so an infinite list loads more rows. */
export async function loadMore() {
  const { tabId } = await activeTab();
  await scriptingApi().executeScript({
    target: { tabId },
    func: () => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    }
  });
  await sleep(1_200);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function runCommand(
  method: BrowserMethod,
  params: Record<string, unknown>
): Promise<unknown> {
  switch (method) {
    case "tabs":
      return await tabs();
    case "read":
    case "extract":
      return await readPage();
    case "scrape": {
      const tableIndex =
        typeof params.tableIndex === "number" ? params.tableIndex : undefined;
      const maxRows =
        typeof params.maxRows === "number"
          ? Math.min(Math.max(Math.trunc(params.maxRows), 1), 500)
          : 200;
      return await scrapePage(tableIndex, maxRows);
    }
    default:
      throw new CommandError(
        "unsupported",
        `The extension does not support ${method} yet.`
      );
  }
}
