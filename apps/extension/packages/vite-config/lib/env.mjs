import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

export const isDev = process.env.__DEV__ === "true";
export const isProduction = !isDev;

const extensionRoot = resolve(import.meta.dirname, "..", "..", "..");

// Each build reads only its own file, .env.development or .env.production
// (plus a .local override), never a shared .env: a local Worker URL meant
// for `bun run dev` must not reach a store build.
const mode = isDev ? "development" : "production";
const fileEnv = Object.assign(
  {},
  ...[`.env.${mode}`, `.env.${mode}.local`]
    .map((name) => resolve(extensionRoot, name))
    .filter((path) => existsSync(path))
    .map((path) => parseEnv(readFileSync(path, "utf8")))
);
const env = { ...fileEnv, ...process.env };

/**
 * The Runlet deployment the extension signs in to and runs its models on:
 * VITE_RUNLET_URL from .env.development (`bun run dev`, e.g.
 * http://localhost:5173) or .env.production (`build`, `zip`). The default
 * is the deployment in apps/server/wrangler.jsonc.
 */
export const runletUrl = (env.VITE_RUNLET_URL || "https://runlet.us").replace(
  /\/+$/,
  ""
);
