/**
 * Centralized application constants
 * Change API_URL here to switch between production and development
 */

/** API base URL - modify this to switch environments */

// export const API_URL = "http://localhost:8788";
export const API_URL = "https://onpiste.work";

/** Application routes */
export const APP_ROUTES = {
  DASHBOARD: `${API_URL}/dashboard`,
  DOCS: `${API_URL}/docs`,
} as const;

/** HTTP headers */
export const HTTP_HEADERS = {
  REFERER: API_URL,
} as const;
