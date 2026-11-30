// build.mjs resolves this import to lib/i18n-prod.ts in production builds,
// which uses chrome.i18n instead of bundling every locale.
export { t } from "./lib/i18n-dev";
