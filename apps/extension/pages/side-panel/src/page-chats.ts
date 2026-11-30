/**
 * Which chat holds each page's auto-summary, so coming back to a page
 * reopens its chat instead of summarizing it again (as onpiste did with
 * its per-URL sessions). Kept across panel openings, newest last.
 */
const KEY = "cot-page-chats";

/** Pages remembered; older ones are summarized afresh. */
const LIMIT = 200;

type PageChats = [page: string, chatId: string][];

/** A page's address without its #fragment, which doesn't change the page. */
export function pageKey(url: string) {
  return url.split("#")[0] ?? url;
}

async function load(): Promise<PageChats> {
  const stored = (await chrome.storage.local.get(KEY))[KEY];
  // Our own value, written below.
  return Array.isArray(stored) ? (stored as PageChats) : [];
}

export async function chatForPage(page: string) {
  return (await load()).find(([p]) => p === page)?.[1] ?? null;
}

export async function rememberPageChat(page: string, chatId: string) {
  const entries = (await load()).filter(([p]) => p !== page);
  entries.push([page, chatId]);
  await chrome.storage.local.set({ [KEY]: entries.slice(-LIMIT) });
}
