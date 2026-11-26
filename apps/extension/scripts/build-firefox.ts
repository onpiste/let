/**
 * Copies the Chrome build and swaps in Firefox's manifest. The background is
 * a classic IIFE, so Firefox can load it as an event page.
 */

import { cp, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "dist-firefox");

await rm(out, { recursive: true, force: true });
await cp(join(root, "dist"), out, { recursive: true });
await cp(join(root, "manifests", "firefox.json"), join(out, "manifest.json"));
process.stdout.write(`Firefox build ready at ${out}\n`);
