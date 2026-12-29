import { clipboard, dialog, ipcMain, type BrowserWindow } from "electron";

import {
  parseOrigin,
  sanitizePolicy,
  type Controller
} from "@cot/desktop-link";

export function registerIpc(
  controller: Controller,
  window: () => BrowserWindow | null
) {
  ipcMain.handle("state:get", () => controller.state());
  ipcMain.handle("sign-in", () => controller.signIn());
  ipcMain.handle("sign-out", () => controller.signOut());
  ipcMain.handle("rotate-secret", () => controller.rotateSecret());
  ipcMain.handle("set-policy", (_e, patch: unknown) =>
    controller.setPolicy(sanitizePolicy(patch))
  );
  ipcMain.handle("set-origin", (_e, origin: unknown) =>
    controller.setOrigin(parseOrigin(origin))
  );
  ipcMain.handle("set-tunnel", (_e, host: unknown, token: unknown) => {
    if (typeof host !== "string" || typeof token !== "string") return;
    controller.setTunnel(host, token);
  });
  ipcMain.handle("pick-folder", async () => {
    const win = window();
    const options = { properties: ["openDirectory" as const] };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle("copy-mcp-url", () => {
    const url = controller.mcpUrl();
    if (url) void clipboard.writeText(url);
    return url !== null;
  });
}
