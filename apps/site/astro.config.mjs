import { readFileSync } from "node:fs";

import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

/**
 * The public address: the Worker's custom domain in
 * apps/server/wrangler.jsonc, so a fork sets its domain in one place.
 * SITE_URL overrides it (a preview deployment, say).
 */
function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const wrangler = readFileSync(
    new URL("../server/wrangler.jsonc", import.meta.url),
    "utf8"
  );
  const domain = /"pattern":\s*"([^"/*]+)"/.exec(wrangler)?.[1];
  return domain ? `https://${domain}` : "http://localhost:5173";
}

// Static HTML only: the Runlet Worker serves these files next to the app
// (apps/web/site-pages.ts copies them into its build).
export default defineConfig({
  site: siteUrl(),
  output: "static",
  trailingSlash: "ignore",
  build: { format: "directory" },
  vite: { plugins: [tailwindcss()] }
});
