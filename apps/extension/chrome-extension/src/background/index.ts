import { createLogger } from "@runlet/extension-logger";
import "webextension-polyfill";

import {
  API_URL,
  DEFAULT_GENERAL_SETTINGS,
  extensionAuthStore,
  firewallStore,
  generalSettingsStore
} from "@runlet/extension-storage";

import { handleAuthMessage, initializeAuthHandler } from "./auth/authHandler";
import BrowserContext from "./browser/context";
import { injectBuildDomTreeScripts } from "./browser/dom/service";
import { GET_PAGE_CONTENT, readPageContent } from "./page-content";
import { RunletLink } from "./runlet-link/bridge";

const logger = createLogger("background-main");

const browserContext = new BrowserContext({});

// Setup side panel behavior
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// Runlet drives this browser over BrowserLink while the user is signed in.
const runletLink = new RunletLink({ browserContext });
void runletLink.start();
extensionAuthStore.subscribe(() => {
  void extensionAuthStore
    .isTokenValid()
    .then((signedIn) => (signedIn ? runletLink.start() : runletLink.stop()));
});

/**
 * The options page's Browser control settings, applied to every operation
 * Runlet runs here: the site firewall, highlights and the start page.
 */
async function applyBrowserSettings() {
  const [firewall, settings] = await Promise.all([
    firewallStore.getFirewall(),
    generalSettingsStore.getSettings()
  ]);
  browserContext.updateConfig({
    allowedUrls: firewall.enabled ? firewall.allowList : [],
    deniedUrls: firewall.enabled ? firewall.denyList : [],
    displayHighlights: settings.displayHighlights,
    homePageUrl: settings.homePageUrl || DEFAULT_GENERAL_SETTINGS.homePageUrl
  });
}
void applyBrowserSettings();
// The firewall and general settings share one store, so one listener does.
generalSettingsStore.subscribe(() => void applyBrowserSettings());

// Page primitives (click, type, state) need the DOM helper in each page.
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (
    tabId &&
    changeInfo.status === "complete" &&
    tab.url?.startsWith("http")
  ) {
    await injectBuildDomTreeScripts(tabId);
  }
});

// Listen for debugger detached event
// if canceled_by_user, remove the tab from the browser context
chrome.debugger.onDetach.addListener(async (source, reason) => {
  logger.info("debugger detached", { source, reason });
  if (reason === "canceled_by_user") {
    if (source.tabId) {
      await browserContext.cleanup();
    }
  }
});

// Cleanup when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  browserContext.removeAttachedPage(tabId);
});

logger.info("background loaded");

// Opens notice page upon upgrade or install
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "update") {
    logger.info(
      "Extension updated to version:",
      chrome.runtime.getManifest().version
    );
  }

  if (details.reason === "install") {
    // Open Runlet after a fresh install, where the user picks their model.
    void chrome.tabs.create({ url: API_URL });
    logger.info(
      "Extension installed, version:",
      chrome.runtime.getManifest().version
    );
  }
});

// Initialize auth handler
initializeAuthHandler().catch((error: unknown) => {
  logger.error("Failed to initialize auth handler:", error);
});

// Track side panel state per tab
const sidePanelState = new Map<number, boolean>();

// Listen for simple messages (e.g., from options page)
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  // Handle FAB click to toggle side panel
  if (message.type === "TOGGLE_SIDE_PANEL") {
    const tabId = _sender.tab?.id;
    if (!tabId) {
      logger.error("TOGGLE_SIDE_PANEL: No tab ID");
      sendResponse({ success: false, error: "No tab ID" });
      return false;
    }

    const isCurrentlyOpen = sidePanelState.get(tabId) ?? false;
    logger.info(
      `TOGGLE_SIDE_PANEL for tab ${tabId}: currently ${isCurrentlyOpen ? "open" : "closed"}`
    );

    if (isCurrentlyOpen) {
      // Send message to side panel to close itself
      logger.info("Sending CLOSE_SIDE_PANEL message");
      chrome.runtime
        .sendMessage({ type: "CLOSE_SIDE_PANEL" })
        .then(() => {
          logger.info("CLOSE_SIDE_PANEL message sent successfully");
          sidePanelState.set(tabId, false);
          sendResponse({ success: true, isOpen: false });
        })
        .catch((error) => {
          // Side panel might already be closed
          logger.info(
            "CLOSE_SIDE_PANEL message failed, assuming already closed:",
            error
          );
          sidePanelState.set(tabId, false);
          sendResponse({ success: true, isOpen: false });
        });
    } else {
      // Open the side panel
      logger.info("Opening side panel for tab:", tabId);
      chrome.sidePanel
        .open({ tabId })
        .then(() => {
          logger.info("Side panel opened successfully");
          sidePanelState.set(tabId, true);
          sendResponse({ success: true, isOpen: true });
        })
        .catch((error) => {
          logger.error("Failed to open side panel:", error);
          sendResponse({ success: false, error: String(error) });
        });
    }
    return true; // Indicate async response
  }

  // Handle side panel reporting it was opened (for state tracking)
  if (message.type === "SIDE_PANEL_OPENED") {
    const tabId = message.tabId;
    if (tabId) {
      logger.info("Side panel opened for tab:", tabId);
      sidePanelState.set(tabId, true);
    }
    sendResponse({ success: true });
    return false;
  }

  // Handle side panel reporting it was closed (user closed it manually)
  if (message.type === "SIDE_PANEL_CLOSED") {
    const tabId = message.tabId;
    if (tabId) {
      logger.info("Side panel closed for tab:", tabId);
      sidePanelState.set(tabId, false);
    }
    sendResponse({ success: true });
    return false;
  }

  if (message.type === GET_PAGE_CONTENT && typeof message.tabId === "number") {
    readPageContent(message.tabId)
      .then((page) => sendResponse({ page }))
      .catch((error: unknown) => sendResponse({ error: String(error) }));
    return true; // Indicate async response
  }

  // todo refactor donot like startsWith
  // Handle auth-related messages
  if (message.type?.startsWith("AUTH_")) {
    logger.info("Received auth message:", message.type);
    handleAuthMessage(message, _sender)
      .then((response) => {
        sendResponse(response);
      })
      .catch((error) => {
        logger.error("[Background] Auth message handler error:", error);
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : "Unknown error"
        });
      });
    return true; // Indicate async response
  }

  return false;
});
