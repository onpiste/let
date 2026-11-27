import { createLogger } from "@onpiste/logger";

const logger = createLogger("side-panel-bridge");

let sidePanelPort: chrome.runtime.Port | null = null;

export function setSidePanelPort(port: chrome.runtime.Port | null): void {
  sidePanelPort = port;
}

export function isSidePanelConnected(): boolean {
  return sidePanelPort !== null;
}

export function sendToSidePanel(message: unknown): void {
  if (!sidePanelPort) {
    return;
  }
  try {
    sidePanelPort.postMessage(message);
  } catch (error) {
    logger.error("Failed to send message to side panel", error);
  }
}
