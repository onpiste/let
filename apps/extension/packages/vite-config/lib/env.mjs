import { resolve } from "node:path";

import { loadEnv } from "vite";

export const isDev = process.env.__DEV__ === "true";
export const isProduction = !isDev;

const extensionRoot = resolve(import.meta.dirname, "..", "..", "..");
const env = { ...loadEnv("", extensionRoot, "VITE_"), ...process.env };

/**
 * The Cot deployment the extension signs in to and runs its models on.
 * Set VITE_COT_URL in apps/extension/.env (http://localhost:5173 for
 * `bun run dev`); the default is the deployment in apps/server/wrangler.jsonc.
 */
export const cotUrl = (env.VITE_COT_URL || "https://runlet.us").replace(
  /\/+$/,
  ""
);
