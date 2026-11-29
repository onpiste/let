import { AUTH_ROUTES, LLM_BASE_PATH } from "@cot/shared";

/** Replaced at build time by @cot/extension-vite-config (VITE_COT_URL). */
declare const __COT_URL__: string;

/** The Cot deployment: sign-in, the user's model, settings. */
export const API_URL = __COT_URL__;

/** OpenAI-compatible base URL that runs on the user's Cot model. */
export const COT_LLM_BASE_URL = `${API_URL}${LLM_BASE_PATH}`;

export const COT_ROUTES = {
  login: `${API_URL}${AUTH_ROUTES.login}`,
  token: `${API_URL}${AUTH_ROUTES.token}`,
  me: `${API_URL}${AUTH_ROUTES.me}`
} as const;

/**
 * The summary prompt (onpiste's): the side panel's "Summarize" button and
 * auto-summary use it unless the user wrote their own in the options page.
 * The page's text travels with it (pagePart in @cot/shared).
 */
export const AUTO_SUMMARY_PROMPT = `Summarize this page. Start with a short paragraph on what it is about, then list the 3-5 key points and the 3-5 main topics as markdown bullets (one or two sentences each). Stay objective, use only what the page says, and keep it under 1000 words.`;

/** Application routes */
export const APP_ROUTES = {
  /** Model, keys and persona live in Cot's settings page. */
  DASHBOARD: `${API_URL}/settings`,
  DOCS: API_URL
} as const;

/** HTTP headers */
export const HTTP_HEADERS = {
  REFERER: API_URL
} as const;

/**
 * Usage stats, cloud config sync and feedback were onpiste.work endpoints
 * that Cot doesn't serve (yet; see apps/extension/README.md). While this is
 * false those services do nothing instead of failing on every call.
 */
export const CLOUD_SYNC_ENABLED = false;
