import "@workspace/ui/globals.css";
import SidePanel from "@src/SidePanel";
import { createRoot } from "react-dom/client";

// Listen for close message from background script (triggered by FAB toggle)
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "CLOSE_SIDE_PANEL") {
    window.close();
  }
});

// Notify background when side panel is opened (for state tracking)
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tabId = tabs[0]?.id;
  if (tabId) {
    chrome.runtime.sendMessage({ type: "SIDE_PANEL_OPENED", tabId }).catch(() => {
      // Silently fail if background is not ready
    });
  }
});

// Notify background when side panel is closed (for state tracking)
window.addEventListener("beforeunload", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id;
    if (tabId) {
      chrome.runtime.sendMessage({ type: "SIDE_PANEL_CLOSED", tabId });
    }
  });
});

function init() {
  const appContainer = document.querySelector("#app-container");
  if (!appContainer) {
    throw new Error("Can not find #app-container");
  }
  const root = createRoot(appContainer);
  root.render(<SidePanel />);
}

init();
