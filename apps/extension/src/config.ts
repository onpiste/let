/** Shared storage keys and the connection status shown in options. */

import browser from "webextension-polyfill";

export const ORIGIN_KEY = "cot.origin";
export const SESSION_KEY = "cot.session";
const STATUS_KEY = "cot.status";
const DEFAULT_ORIGIN = "http://localhost:8787";

export type StatusState = "disconnected" | "connecting" | "connected" | "error";
type Status = { state: StatusState; message: string; at: number };

export async function getConfig() {
  const stored = await browser.storage.local.get([ORIGIN_KEY, SESSION_KEY]);
  const rawOrigin = stored[ORIGIN_KEY];
  const origin =
    typeof rawOrigin === "string" && rawOrigin.trim()
      ? rawOrigin.trim().replace(/\/$/, "")
      : DEFAULT_ORIGIN;
  const rawSession = stored[SESSION_KEY];
  const session = typeof rawSession === "string" ? rawSession : "";
  return { origin, session };
}

export async function setStatus(state: StatusState, message: string) {
  const status: Status = { state, message, at: Date.now() };
  await browser.storage.local.set({ [STATUS_KEY]: status });
}
