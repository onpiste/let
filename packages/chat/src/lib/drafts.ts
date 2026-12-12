// What the user typed in each chat but hasn't sent, kept in the browser so
// switching chats or reloading the page loses nothing. Tagged with the user
// so another account on the same browser never sees it. Mirrors
// DraftStore.swift.
const PREFIX = "draft:";
/** Drafts of chats not opened in a while are dropped beyond this many. */
const MAX_DRAFTS = 50;

const key = (userId: string, chatId: string) => `${PREFIX}${userId}:${chatId}`;

export function loadDraft(userId: string, chatId: string): string {
  try {
    return localStorage.getItem(key(userId, chatId)) ?? "";
  } catch {
    return "";
  }
}

/** Saves the draft, or forgets it once it's empty (sent or cleared). */
export function saveDraft(userId: string, chatId: string, text: string) {
  try {
    if (text.trim()) {
      localStorage.setItem(key(userId, chatId), text);
      prune();
    } else {
      localStorage.removeItem(key(userId, chatId));
    }
  } catch {
    // Storage full or blocked; drafts are only a convenience.
  }
}

/** Keeps the store from growing without end. */
function prune() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_DRAFTS))) {
    localStorage.removeItem(k);
  }
}
