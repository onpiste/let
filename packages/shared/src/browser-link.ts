import type { FeedSite } from "./feed";

/**
 * Lets the assistant use the user's own browser through the Cot browser
 * extension (apps/extension). The extension keeps one WebSocket open to
 * `BROWSER_LINK_ROUTE`; while it is connected, every chat (web, iOS,
 * Telegram) gets the browser tools, and each call runs in that browser.
 *
 * Browsers can't set headers on a WebSocket, so the extension sends its
 * bearer token (from `AUTH_ROUTES.token`) as the second subprotocol:
 * `new WebSocket(url, [BROWSER_LINK_PROTOCOL, token])`.
 */
export const BROWSER_LINK_ROUTE = "/chat/browser";
export const BROWSER_LINK_PROTOCOL = "cot-browser";

/** Keep-alive text the extension sends every ~20 s; the server answers pong. */
export const BROWSER_LINK_PING = "ping";
export const BROWSER_LINK_PONG = "pong";

/** Sent once the socket opens. */
export type BrowserHello = {
  type: "hello";
  /** e.g. "Chrome 142 on macOS". */
  name: string;
  version: string;
};

/**
 * Server → extension: run one browser operation. `operation` is one of the
 * extension's BROWSER_OPERATIONS (apps/extension/packages/mcp); `params`
 * are that operation's parameters.
 */
export type BrowserCall = {
  type: "call";
  id: string;
  operation: string;
  params: Record<string, unknown>;
};

/** Extension → server: the outcome of a `BrowserCall`. */
export type BrowserResult =
  | { type: "result"; id: string; ok: true; result: unknown }
  | { type: "result"; id: string; ok: false; error: string };

export type BrowserClientFrame = BrowserHello | BrowserResult;

/** What the assistant knows about the connected browser. */
export type BrowserLinkStatus = {
  connected: boolean;
  name: string | null;
  version: string | null;
};

/**
 * The operations a `BrowserCall` can name. Reads never change the browser;
 * actions do, and the assistant asks before running them.
 */
export const BROWSER_LINK_OPS = {
  /** URL, title, open tabs and the numbered interactive elements. */
  state: "state",
  /** The page's main content as text (a transcript on YouTube videos). */
  readPage: "read_page",
  /** The rows of a data table or repeated list on the page (the scraper). */
  extractTable: "extract_table",
  navigate: "navigate",
  openTab: "open_tab",
  switchTab: "switch_tab",
  click: "click",
  type: "type",
  pressKey: "press_key",
  scroll: "scroll",
  back: "back",
  /** A JPEG of the current tab's visible part, as a `BrowserScreenshot`. */
  screenshot: "screenshot",
  /**
   * For the feed, not a chat tool: the posts a site shows this user, read in
   * a background tab that closes again. Takes `ReadPostsParams`.
   */
  readPosts: "read_posts"
} as const;

export type BrowserLinkOp =
  (typeof BROWSER_LINK_OPS)[keyof typeof BROWSER_LINK_OPS];

/** `query` null: the posts of the accounts they follow, or the home page. */
export type ReadPostsParams = { site: FeedSite; query: string | null };

/** One post, as the extension found it on the page. */
export type SitePost = {
  url: string;
  author: string;
  text: string;
  image: string | null;
};

/** The chat tool that shows the model (and the chat) the user's tab. */
export const BROWSER_SCREENSHOT_TOOL = "browserScreenshot";

/** The `screenshot` operation's result, and the screenshot tool's output. */
export type BrowserScreenshot = {
  mediaType: "image/jpeg";
  /** Base64, without a `data:` prefix. */
  data: string;
};

/** The screenshot in a tool part's output, or null if it holds none. */
export function screenshotOf(output: unknown): BrowserScreenshot | null {
  if (typeof output !== "object" || output === null) return null;
  const { mediaType, data } = output as Partial<BrowserScreenshot>;
  return mediaType === "image/jpeg" && typeof data === "string" && data
    ? { mediaType, data }
    : null;
}
