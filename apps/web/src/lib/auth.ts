import { clearChatCache } from "@runlet/chat/lib/chat-cache";
import { tracedFetch } from "@runlet/chat/lib/dev-log";
import { AUTH_ROUTES, PAGE_USER_ID, type User } from "@runlet/shared";

// The Worker routes /chat and /pi to the signed-in user's own assistant
// instance, so the session cookie is the only identity the client holds.

/**
 * The user the server put in the page (`/` only), so the app opens without
 * a request; undefined on another path. Mirrors the user AuthModel.swift
 * keeps in the Keychain.
 */
export function pageUser(): User | undefined {
  const json = document.getElementById(PAGE_USER_ID)?.textContent;
  // Trust boundary: written by our own server (pageUserTag).
  return json ? (JSON.parse(json) as User) : undefined;
}

export async function fetchCurrentUser(): Promise<User | null> {
  const res = await tracedFetch(AUTH_ROUTES.me, {
    headers: { Accept: "application/json" }
  });
  if (res.status === 401) return null;
  if (!res.ok) {
    throw new Error(`Failed to load the current user (${res.status})`);
  }
  return (await res.json()) as User;
}

export async function signOut() {
  clearChatCache();
  await tracedFetch(AUTH_ROUTES.logout, { method: "POST" }).catch(() => {});
}
