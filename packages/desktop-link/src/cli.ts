import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { defaultPolicy } from "./bridge/policy";
import { aesGcmCrypto } from "./cipher";
import { ensureCloudflared } from "./cloudflared";
import { runCommand } from "./commands";
import { Controller, type Prefs } from "./controller";
import { JsonStore } from "./json-store";
import { serveStdio } from "./stdio";
import { Vault } from "./vault";

/**
 * Sidecar entry for hosts that aren't Electron (Picot's Tauri app). Compiled
 * with `bun build --compile`; the host spawns it and talks over stdio (see
 * stdio.ts). Usage: cot-link --data-dir <dir> --origin <url> [--app-name n]
 */

/** Opens a sign-in page in the default browser; only http(s) URLs. */
function openBrowser(url: string) {
  if (!/^https?:\/\//.test(url)) return;
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? // `start` would read `&` in the query as a command separator.
          ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  spawn(command, args, { detached: true, stdio: "ignore" }).unref();
}

const { values } = parseArgs({
  options: {
    "data-dir": { type: "string" },
    origin: { type: "string" },
    "app-name": { type: "string" }
  }
});
const dir = values["data-dir"];
if (!dir) {
  process.stderr.write("cot-link: --data-dir is required\n");
  process.exit(2);
}
mkdirSync(dir, { recursive: true });

await serveStdio({
  input: process.stdin,
  output: process.stdout,
  start: async (key, emit, { picot }) => {
    const controller = new Controller({
      vault: new Vault(join(dir, "vault.bin"), aesGcmCrypto(key)),
      policy: new JsonStore(join(dir, "policy.json"), defaultPolicy()),
      prefs: new JsonStore<Prefs>(join(dir, "prefs.json"), {
        origin: values.origin ?? "https://runlet.us",
        tunnelHost: ""
      }),
      computerName: hostname(),
      appName: values["app-name"] ?? "Picot",
      openBrowser,
      cloudflared: () => ensureCloudflared(join(dir, "bin")),
      onChange: emit,
      picot
    });
    await controller.start();
    return {
      run: (method, params) => runCommand(controller, method, params),
      stop: () => controller.stop()
    };
  }
});
process.exit(0);
