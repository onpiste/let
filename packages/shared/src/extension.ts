/**
 * The browser-extension bridge: one outbound WebSocket per signed-in account.
 * The Worker routes `/extension?ticket=…` to that account's `BrowserHost`,
 * which sends commands to the extension and waits for results. Everything
 * here is runtime-agnostic so the Worker, the extension and tests agree.
 */

/** The WebSocket path the extension opens. */
export const EXTENSION_ROUTE = "/extension";

/** The query parameter carrying a one-time ticket. */
export const EXTENSION_TICKET_PARAM = "ticket";

/** How long a ticket may be used; it is consumed on connect. */
export const EXTENSION_TICKET_TTL_SECONDS = 60;

/** Which browser engine answered. */
export type BrowserDriver = "chrome" | "firefox";

/** What the connected driver can do; the server only offers these tools. */
export type BrowserCapabilities = {
  screenshot: boolean;
  trustedInput: boolean;
  frames: boolean;
  scrape: boolean;
};

/** One open tab, as the extension reports it. */
export type BrowserTab = {
  id: number;
  windowId: number;
  title: string;
  url: string;
  active: boolean;
};

/** The visible text of a page, for reading and summarising. */
export type PageText = {
  url: string;
  title: string;
  text: string;
};

/** What the extension sends to have Cot summarise a page. */
export type PageSummaryRequest = PageText;

/** A table candidate, for the scraper's table picker. */
export type BrowserTableOption = {
  index: number;
  label: string;
  rows: number;
  columns: number;
};

/** How the scraper can get more rows from the current page. */
export type BrowserPagination = {
  kind: "next" | "scroll" | "none";
  label?: string;
};

/** One table extracted from the page. */
export type ScrapeTable = {
  url: string;
  title: string;
  tableIndex: number;
  tableCount: number;
  fields: string[];
  rows: string[][];
  totalRows: number;
};

/**
 * Methods a command may ask for. Only `tabs` is implemented by the first
 * slice; the rest are reserved so the protocol does not churn.
 */
export const BROWSER_METHODS = [
  "tabs",
  "open",
  "snapshot",
  "read",
  "click",
  "type",
  "scroll",
  "key",
  "screenshot",
  "extract",
  "scrape"
] as const;

export type BrowserMethod = (typeof BROWSER_METHODS)[number];

/** A command from the server to the extension. */
export type BrowserCommand = {
  type: "command";
  id: string;
  method: BrowserMethod;
  params: Record<string, unknown>;
};

/** Why a command failed, so tools can say something useful. */
export const BROWSER_ERROR_CODES = [
  "not_connected",
  "unsupported",
  "forbidden_page",
  "cancelled",
  "timeout",
  "bad_request",
  "failed"
] as const;

export type BrowserErrorCode = (typeof BROWSER_ERROR_CODES)[number];

/** A command's answer. */
export type BrowserResult =
  | { type: "result"; id: string; ok: true; result: unknown }
  | {
      type: "result";
      id: string;
      ok: false;
      error: { code: BrowserErrorCode; message: string };
    };

/** The extension's first frame: what it is and what it can do. */
export type ExtensionHello = {
  type: "hello";
  version: string;
  driver: BrowserDriver;
  capabilities: BrowserCapabilities;
};

export type ExtensionHeartbeat = { type: "heartbeat" };

export type ExtensionEvent = {
  type: "event";
  kind: string;
  data?: unknown;
};

/** Frames the extension sends. */
export type ExtensionToServerMessage =
  | ExtensionHello
  | ExtensionHeartbeat
  | ExtensionEvent
  | BrowserResult;

/** Frames the server sends. */
export type ServerToExtensionMessage = BrowserCommand | { type: "ping" };

/** What POST /auth/extension-ticket returns. */
export type ExtensionTicketResponse = {
  ticket: string;
  expiresAt: number;
};

/** Tools the browser bridge exposes to the model, once they are wired. */
export const BROWSER_TOOL_NAMES = [
  "browserTabs",
  "browserOpen",
  "browserSnapshot",
  "browserRead",
  "browserClick",
  "browserType",
  "browserScroll",
  "browserKey",
  "browserScreenshot",
  "browserExtract",
  "browserScrape"
] as const;
