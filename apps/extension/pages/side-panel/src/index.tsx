// Runlet's chat styles, in the order apps/web/src/styles/index.css uses.
import "./index.css";
import "@runlet/chat/styles/tokens.css";
import "@runlet/chat/styles/base.css";
import "@runlet/chat/styles/topbar.css";
import "@runlet/chat/styles/layout.css";
import "@runlet/chat/styles/chat.css";
import "@runlet/chat/styles/home.css";
import "@runlet/chat/styles/reply.css";
import "@runlet/chat/styles/history.css";
import "@runlet/chat/styles/tools.css";
import "@runlet/chat/styles/artifacts.css";
import "@runlet/chat/styles/interaction.css";
import "./page-bar.css";
import { createRoot } from "react-dom/client";

import { startDevLog } from "@runlet/chat/lib/dev-log";
import { applyTheme } from "@runlet/extension-shared/lib/theme";

import { App } from "./app";
import { connectToRunlet } from "./runlet-connection";

applyTheme();
connectToRunlet();
startDevLog();

// The page's floating button toggles the panel through the service worker.
chrome.runtime.onMessage.addListener((message: { type?: string }) => {
  if (message.type === "CLOSE_SIDE_PANEL") window.close();
});
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tabId = tabs[0]?.id;
  if (tabId) {
    chrome.runtime
      .sendMessage({ type: "SIDE_PANEL_OPENED", tabId })
      .catch(() => {});
  }
});
window.addEventListener("beforeunload", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id;
    if (tabId)
      void chrome.runtime.sendMessage({ type: "SIDE_PANEL_CLOSED", tabId });
  });
});

const container = document.getElementById("root");
if (!container) throw new Error("index.html is missing #root");
createRoot(container).render(<App />);
