/** Saved prompts, kept in the extension's own storage. */

import browser from "webextension-polyfill";

const KEY = "cot.bookmarks";
const MAX_TITLE = 120;
const MAX_CONTENT = 4_000;

export type Bookmark = {
  id: string;
  title: string;
  content: string;
  createdAt: number;
};

function isBookmark(value: unknown): value is Bookmark {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Bookmark).id === "string" &&
    typeof (value as Bookmark).title === "string" &&
    typeof (value as Bookmark).content === "string" &&
    typeof (value as Bookmark).createdAt === "number"
  );
}

export async function listBookmarks(): Promise<Bookmark[]> {
  const stored = await browser.storage.local.get(KEY);
  const value = stored[KEY];
  if (!Array.isArray(value)) return [];
  return value.filter(isBookmark).toSorted((a, b) => b.createdAt - a.createdAt);
}

async function save(bookmarks: Bookmark[]) {
  await browser.storage.local.set({ [KEY]: bookmarks });
}

export async function addBookmark(title: string, content: string) {
  const cleanTitle = title.trim().slice(0, MAX_TITLE);
  const cleanContent = content.trim().slice(0, MAX_CONTENT);
  if (!cleanTitle || !cleanContent) {
    throw new Error("A bookmark needs a title and content.");
  }
  const next: Bookmark[] = [
    {
      id: crypto.randomUUID(),
      title: cleanTitle,
      content: cleanContent,
      createdAt: Date.now()
    },
    ...(await listBookmarks())
  ];
  await save(next);
  return next;
}

export async function removeBookmark(id: string) {
  const next = (await listBookmarks()).filter((bookmark) => bookmark.id !== id);
  await save(next);
  return next;
}
