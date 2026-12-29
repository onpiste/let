// Cot's chat styles, in the order apps/web/src/styles/index.css uses.
import "./index.css";
import "@cot/chat/styles/tokens.css";
import "@cot/chat/styles/base.css";
import "@cot/chat/styles/topbar.css";
import "@cot/chat/styles/layout.css";
import "@cot/chat/styles/chat.css";
import "@cot/chat/styles/home.css";
import "@cot/chat/styles/reply.css";
import "@cot/chat/styles/history.css";
import "@cot/chat/styles/activity.css";
import "@cot/chat/styles/tools.css";
import "@cot/chat/styles/artifacts.css";
import "@cot/chat/styles/interaction.css";
import "./page-bar.css";
import { createRoot } from "react-dom/client";

import { startDevLog } from "@cot/chat/lib/dev-log";
import { applyTheme } from "@cot/extension-shared/lib/theme";

import { App } from "./app";
import { connectToCot } from "./cot-connection";

applyTheme();
connectToCot();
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
