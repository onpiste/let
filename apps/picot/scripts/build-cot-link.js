#!/usr/bin/env node
/**
 * Compile the Cot link sidecar (`@cot/desktop-link`, packages/desktop-link)
 * into one executable under `src-tauri/resources/cot-link/`, which Tauri
 * bundles next to the pi runtime. The Rust host (src-tauri/src/cot_link.rs)
 * spawns it to sign in to Cot and serve this computer's MCP bridge.
 *
 * `bun build --compile` embeds the Bun runtime, so the app needs no Node.
 * Set COT_LINK_TARGET (e.g. bun-darwin-x64) to cross-compile in CI.
 */

const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const entry = path.join(root, "..", "..", "packages", "desktop-link", "src", "cli.ts");
const target = process.env.COT_LINK_TARGET;
const windows = target ? target.includes("windows") : process.platform === "win32";
const outDir = path.join(root, "src-tauri", "resources", "cot-link");
const outfile = path.join(outDir, windows ? "cot-link.exe" : "cot-link");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const args = ["build", entry, "--compile", "--minify", "--outfile", outfile];
if (target) args.push(`--target=${target}`);
const result = spawnSync("bun", args, { stdio: "inherit" });
if (result.status !== 0) {
  console.error("[build-cot-link] bun build failed");
  process.exit(result.status ?? 1);
}
console.log(`[build-cot-link] wrote ${path.relative(root, outfile)}`);
