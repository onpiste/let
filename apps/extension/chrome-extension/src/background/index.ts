import { createLogger } from "@cot/extension-logger";
import { BROWSER_OPERATIONS } from "@cot/extension-mcp/constants";
import "webextension-polyfill";

import {
  API_URL,
  DEFAULT_GENERAL_SETTINGS,
  extensionAuthStore,
  firewallStore,
  generalSettingsStore
} from "@cot/extension-storage";

import { Executor } from "./agent/executor";
import { createChatModel } from "./agent/helper";
import { handleAuthMessage, initializeAuthHandler } from "./auth/authHandler";
import BrowserContext from "./browser/context";
import { injectBuildDomTreeScripts } from "./browser/dom/service";
import { CotLink } from "./cot-link/bridge";
import {
  CustomHandler,
  InteractionHandler,
  KeyboardHandler,
  NavigationHandler,
  ScrollHandler,
  StateHandler,
  TabHandler,
  WaitHandler
} from "./mcp/browser-handlers";
import { NavigateHandler } from "./mcp/navigate-handler";
import { WebSocketHostManager } from "./mcp/websocket-host-manager";
import { GET_PAGE_CONTENT, readPageContent } from "./page-content";
import { RunTaskHandler } from "./task";

const logger = createLogger("background-main");

const browserContext = new BrowserContext({});

// Setup side panel behavior
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// Setup MCP Host Manager with WebSocket
const mcpHostManager = new WebSocketHostManager();

// Create handler instances with required dependencies
const runTaskHandler = new RunTaskHandler(browserContext, setupExecutor);

// Cot drives this browser over BrowserLink while the user is signed in.
const cotLink = new CotLink({
  browserContext,
  runTask: runTaskHandler.handleRunTask.bind(runTaskHandler)
});
void cotLink.start();
extensionAuthStore.subscribe(() => {
  void extensionAuthStore
    .isTokenValid()
    .then((signedIn) => (signedIn ? cotLink.start() : cotLink.stop()));
});
const navigateHandler = new NavigateHandler(browserContext);

// Create browser operation handlers
const navigationHandler = new NavigationHandler(browserContext);
const interactionHandler = new InteractionHandler(browserContext);
const keyboardHandler = new KeyboardHandler(browserContext);
const scrollHandler = new ScrollHandler(browserContext);
const waitHandler = new WaitHandler(browserContext);
const tabHandler = new TabHandler(browserContext);
const stateHandler = new StateHandler(browserContext);
const customHandler = new CustomHandler(browserContext);

// Register RPC method handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.RUN_TASK,
  runTaskHandler.handleRunTask.bind(runTaskHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.NAVIGATE_TO,
  navigateHandler.handleNavigateTo.bind(navigateHandler)
);

// Register browser navigation handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GO_BACK,
  navigationHandler.handleGoBack.bind(navigationHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GO_FORWARD,
  navigationHandler.handleGoForward.bind(navigationHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.REFRESH,
  navigationHandler.handleRefreshPage.bind(navigationHandler)
);

// Register browser interaction handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.CLICK,
  interactionHandler.handleClick.bind(interactionHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SEND_KEYS,
  keyboardHandler.handleSendKeys.bind(keyboardHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SELECT_OPTION,
  interactionHandler.handleSelectOption.bind(interactionHandler)
);

// Register keyboard handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.PRESS_KEY,
  keyboardHandler.handlePressKey.bind(keyboardHandler)
);

// Register scroll handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_TO_PERCENT,
  scrollHandler.handleScrollToPercent.bind(scrollHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_BY,
  scrollHandler.handleScrollBy.bind(scrollHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_TO_TEXT,
  scrollHandler.handleScrollToText.bind(scrollHandler)
);

// Register wait handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.WAIT,
  waitHandler.handleWait.bind(waitHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.WAIT_FOR_ELEMENT,
  waitHandler.handleWaitForElement.bind(waitHandler)
);

// Register tab management handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SWITCH_TAB,
  tabHandler.handleSwitchTab.bind(tabHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.OPEN_TAB,
  tabHandler.handleOpenTab.bind(tabHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.CLOSE_TAB,
  tabHandler.handleCloseTab.bind(tabHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_TABS,
  tabHandler.handleGetTabs.bind(tabHandler)
);

// Register state handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_STATE,
  stateHandler.handleGetState.bind(stateHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_URL,
  stateHandler.handleGetUrl.bind(stateHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_TITLE,
  stateHandler.handleGetTitle.bind(stateHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SNAPSHOT,
  stateHandler.handleSnapshot.bind(stateHandler)
);

// Register custom handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCREENSHOT,
  customHandler.handleScreenshot.bind(customHandler)
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_CONSOLE_LOGS,
  customHandler.handleGetConsoleLogs.bind(customHandler)
);

// No longer open side panel on action click, now using popup instead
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
    // Open Cot after a fresh install, where the user picks their model.
    void chrome.tabs.create({ url: API_URL });
    logger.info(
      "Extension installed, version:",
      chrome.runtime.getManifest().version
    );
  }
});

// Set uninstall URL to collect feedback
chrome.runtime.setUninstallURL(
  "https://docs.google.com/forms/d/e/1FAIpQLSeNo8-IP6lEzh9xaPHtPcmow3FHCGEhitWW4QYrJizKFyMmdg/viewform"
);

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

  // Handle MCP Host related messages
  if (message.type === "startMcpHost") {
    // Start MCP Host process with provided options
    logger.info("Received request to start MCP Host:", message.options);

    // Update WebSocket URL if provided
    if (message.options?.wsUrl) {
      mcpHostManager.setWebSocketUrl(message.options.wsUrl);
    }

    // Use Promise-based connect method
    mcpHostManager
      .connect()
      .then((success) => {
        logger.info("MCP Host connection successful:", success);
        sendResponse({ success });
      })
      .catch((error) => {
        // Check if this is our structured error or a regular error
        if (error && typeof error === "object" && "code" in error) {
          // This is our structured McpError
          logger.error(
            `Failed to connect to MCP Host: [${error.code}] ${error.message}`
          );

          // Log additional context based on error code
          if (error.code === "MCP_HOST_NOT_FOUND") {
            logger.error(
              "This error indicates the MCP Host is not running or not accessible."
            );
            logger.error(
              "Make sure the MCP Host is started and listening on the correct WebSocket port."
            );
          }

          // Send the structured error back to the UI
          sendResponse({
            success: false,
            error: error // Pass the entire error object
          });
        } else {
          // Handle legacy or unexpected errors
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          logger.error("Failed to connect to MCP Host:", errorMessage);

          // Send the error back to the UI
          sendResponse({
            success: false,
            error: {
              code: "MCP_UNKNOWN_ERROR",
              message: errorMessage
            }
          });
        }

        // Log last error from Chrome runtime for debugging
        if (chrome.runtime.lastError) {
          logger.error("Chrome runtime last error:", chrome.runtime.lastError);
        }
      });

    return true; // Indicate async response
  }

  if (message.type === "stopMcpHost") {
    // Stop/Disconnect MCP Host
    logger.info("Received request to stop MCP Host");

    try {
      // For WebSocket, stop means disconnect
      mcpHostManager.disconnect();
      logger.info("WebSocket connection disconnected");
      sendResponse({ success: true });
    } catch (error) {
      logger.error("Error during disconnect:", error);
      sendResponse({ success: false, error: String(error) });
    }

    return false; // Synchronous response
  }

  if (message.type === "getMcpHostStatus") {
    // Return current MCP Host status
    const status = mcpHostManager.getStatus();
    logger.info("Returning MCP Host status:", status);
    sendResponse({ status });
    return false; // Synchronous response
  }

  if (message.type === "validateMcpConnection") {
    // Validate MCP connection by attempting a quick ping
    logger.info("Received request to validate MCP connection");

    if (!mcpHostManager.getStatus().isConnected) {
      logger.info("MCP Host status shows disconnected, validation failed");
      sendResponse({ success: false, reason: "Status shows disconnected" });
      return false;
    }

    // Attempt a quick ping to verify actual connection
    mcpHostManager
      .rpcRequest(
        { method: "ping", params: {} },
        { timeout: 1000 } // Very short timeout for validation
      )
      .then((response) => {
        const isValid =
          response &&
          (response.result !== undefined || response.error === undefined);
        logger.info("MCP connection validation result:", isValid);
        sendResponse({
          success: isValid,
          timestamp: isValid ? Date.now() : null
        });
      })
      .catch((error) => {
        // logger.warning("MCP connection validation failed:", error);
        sendResponse({
          success: false,
          reason: error.message,
          timestamp: null
        });
      });

    return true; // Indicate async response
  }

  if (message.type === "runNpmScript") {
    // Run npm script in the specified project directory
    // NOTE: This feature is not supported in Chrome Extension service workers
    // as Node.js modules (child_process, util) are not available in browser environment
    logger.error(
      "runNpmScript is not supported in Chrome Extension environment"
    );
    sendResponse({
      success: false,
      error: "runNpmScript is not supported in Chrome Extension environment",
      scriptName: message.scriptName
    });
    return false;
  }

  return false;
});

async function setupExecutor(
  taskId: string,
  task: string,
  browserContext: BrowserContext
) {
  logger.info("setupExecutor", taskId, task);
  // Both agents run on the user's Cot model; this throws when signed out.
  const navigatorLLM = await createChatModel("navigator");
  const plannerLLM = await createChatModel("planner");

  // Apply firewall settings to browser context
  const firewall = await firewallStore.getFirewall();
  if (firewall.enabled) {
    browserContext.updateConfig({
      allowedUrls: firewall.allowList,
      deniedUrls: firewall.denyList
    });
  } else {
    browserContext.updateConfig({
      allowedUrls: [],
      deniedUrls: []
    });
  }

  const generalSettings = await generalSettingsStore.getSettings();
  browserContext.updateConfig({
    minimumWaitPageLoadTime: generalSettings.minWaitPageLoad / 1000.0,
    displayHighlights: generalSettings.displayHighlights,
    homePageUrl:
      generalSettings.homePageUrl || DEFAULT_GENERAL_SETTINGS.homePageUrl
  });

  const executor = new Executor(task, taskId, browserContext, navigatorLLM, {
    plannerClient: plannerLLM,
    agentOptions: {
      maxSteps: generalSettings.maxSteps,
      maxFailures: generalSettings.maxFailures,
      maxActionsPerStep: generalSettings.maxActionsPerStep,
      // Force off to ignore legacy local storage values.
      // Previous behavior:
      // useVision: generalSettings.useVision,
      // useVisionForPlanner: generalSettings.useVisionForPlanner,
      useVision: false,
      useVisionForPlanner: false,
      planningInterval: generalSettings.planningInterval
    },
    generalSettings: generalSettings
  });

  return executor;
}
