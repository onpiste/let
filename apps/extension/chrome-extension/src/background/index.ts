import { t } from "@onpiste/i18n";
import { BROWSER_OPERATIONS } from "@onpiste/mcp/constants";
import {
  AgentNameEnum,
  agentModelStore,
  analyticsSettingsStore,
  DEFAULT_GENERAL_SETTINGS,
  firewallStore,
  generalSettingsStore,
  llmProviderStore,
  modelConfigurationService,
  UseCaseEnum,
} from "@onpiste/storage";
import "webextension-polyfill";
import { createLogger } from "@onpiste/logger";
import { ExecutionState } from "./agent/event/types";
import { Executor } from "./agent/executor";
import { createChatModel } from "./agent/helper";
import type { OpenAIClient } from "./agent/llm";
import { DEFAULT_AGENT_OPTIONS } from "./agent/types";
import {
  handleAuthMessage,
  handleExternalAuthMessage,
  initializeAuthHandler,
} from "./auth/authHandler";
import BrowserContext from "./browser/context";
import {
  extractMainContent,
  getYouTubeTranscriptData,
  injectBuildDomTreeScripts,
  injectScraperScripts,
  isYouTubeVideoPage,
} from "./browser/dom/service";
import {
  CustomHandler,
  InteractionHandler,
  KeyboardHandler,
  NavigationHandler,
  ScrollHandler,
  StateHandler,
  TabHandler,
  WaitHandler,
} from "./mcp/browser-handlers";
import { NavigateHandler } from "./mcp/navigate-handler";
import { WebSocketHostManager } from "./mcp/websocket-host-manager";
import { getSchedulerService, initializeScheduler, isSchedulerInitialized } from "./scheduler";
import { SchedulerMessageHandlers } from "./scheduler/messaging";
import { analytics } from "./services/analytics";
import { SpeechToTextService } from "./services/speechToText";
import { setSidePanelPort } from "./side-panel/bridge";
import { RunTaskHandler } from "./task";

const logger = createLogger("background-main");

const browserContext = new BrowserContext({});
let currentExecutor: Executor | null = null;
let currentPort: chrome.runtime.Port | null = null;

// Setup side panel behavior
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// Setup MCP Host Manager with WebSocket
const mcpHostManager = new WebSocketHostManager();

// Create handler instances with required dependencies
const runTaskHandler = new RunTaskHandler(browserContext, setupExecutor);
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
  runTaskHandler.handleRunTask.bind(runTaskHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.NAVIGATE_TO,
  navigateHandler.handleNavigateTo.bind(navigateHandler),
);

// Register browser navigation handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GO_BACK,
  navigationHandler.handleGoBack.bind(navigationHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GO_FORWARD,
  navigationHandler.handleGoForward.bind(navigationHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.REFRESH,
  navigationHandler.handleRefreshPage.bind(navigationHandler),
);

// Register browser interaction handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.CLICK,
  interactionHandler.handleClick.bind(interactionHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SEND_KEYS,
  keyboardHandler.handleSendKeys.bind(keyboardHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SELECT_OPTION,
  interactionHandler.handleSelectOption.bind(interactionHandler),
);

// Register keyboard handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.PRESS_KEY,
  keyboardHandler.handlePressKey.bind(keyboardHandler),
);

// Register scroll handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_TO_PERCENT,
  scrollHandler.handleScrollToPercent.bind(scrollHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_BY,
  scrollHandler.handleScrollBy.bind(scrollHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCROLL_TO_TEXT,
  scrollHandler.handleScrollToText.bind(scrollHandler),
);

// Register wait handlers
mcpHostManager.registerRpcMethod(BROWSER_OPERATIONS.WAIT, waitHandler.handleWait.bind(waitHandler));
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.WAIT_FOR_ELEMENT,
  waitHandler.handleWaitForElement.bind(waitHandler),
);

// Register tab management handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SWITCH_TAB,
  tabHandler.handleSwitchTab.bind(tabHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.OPEN_TAB,
  tabHandler.handleOpenTab.bind(tabHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.CLOSE_TAB,
  tabHandler.handleCloseTab.bind(tabHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_TABS,
  tabHandler.handleGetTabs.bind(tabHandler),
);

// Register state handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_STATE,
  stateHandler.handleGetState.bind(stateHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_URL,
  stateHandler.handleGetUrl.bind(stateHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_TITLE,
  stateHandler.handleGetTitle.bind(stateHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SNAPSHOT,
  stateHandler.handleSnapshot.bind(stateHandler),
);

// Register custom handlers
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.SCREENSHOT,
  customHandler.handleScreenshot.bind(customHandler),
);
mcpHostManager.registerRpcMethod(
  BROWSER_OPERATIONS.GET_CONSOLE_LOGS,
  customHandler.handleGetConsoleLogs.bind(customHandler),
);

// No longer open side panel on action click, now using popup instead
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (tabId && changeInfo.status === "complete" && tab.url?.startsWith("http")) {
    await injectBuildDomTreeScripts(tabId);
  }
});

// Listen for debugger detached event
// if canceled_by_user, remove the tab from the browser context
chrome.debugger.onDetach.addListener(async (source, reason) => {
  logger.info("debugger detached", { source, reason });
  if (reason === "canceled_by_user") {
    if (source.tabId) {
      currentExecutor?.cancel();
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
    // Uncomment to open release notes page after extension update
    // const releaseNotesUrl = "https://onpiste.work/changelog";
    // chrome.tabs.create({ url: releaseNotesUrl });
    logger.info("Extension updated to version:", chrome.runtime.getManifest().version);
  }

  if (details.reason === "install") {
    // Open welcome page after fresh install
    const welcomeUrl = "https://onpiste.work";
    chrome.tabs.create({ url: welcomeUrl });
    logger.info("Extension installed, version:", chrome.runtime.getManifest().version);
  }
});

// Set uninstall URL to collect feedback
chrome.runtime.setUninstallURL(
  "https://docs.google.com/forms/d/e/1FAIpQLSeNo8-IP6lEzh9xaPHtPcmow3FHCGEhitWW4QYrJizKFyMmdg/viewform",
);

// Initialize auth handler
initializeAuthHandler().catch((error: unknown) => {
  logger.error("Failed to initialize auth handler:", error);
});

// Initialize analytics service
analytics.init().catch((error: unknown) => {
  logger.error("Failed to initialize analytics:", error);
});

// Listen for analytics settings changes
analyticsSettingsStore.subscribe(() => {
  analytics.updateSettings().catch((error: unknown) => {
    logger.error("Failed to update analytics settings:", error);
  });
});

// Initialize scheduler service
initializeScheduler(setupExecutor).catch((error: unknown) => {
  logger.error("Failed to initialize scheduler:", error);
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
      `TOGGLE_SIDE_PANEL for tab ${tabId}: currently ${isCurrentlyOpen ? "open" : "closed"}`,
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
          logger.info("CLOSE_SIDE_PANEL message failed, assuming already closed:", error);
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
          error: error instanceof Error ? error.message : "Unknown error",
        });
      });
    return true; // Indicate async response
  }

  // Handle scraper apply deletions
  if (message.type === "SCRAPER_APPLY_DELETIONS") {
    (async () => {
      try {
        if (!currentExecutor?.context?.scraperState) {
          sendResponse({
            success: false,
            error: "No active scraper found",
          });
          return;
        }

        const scraperState = currentExecutor.context.scraperState;
        if (scraperState.id !== message.scraperId) {
          sendResponse({
            success: false,
            error: "Scraper ID mismatch",
          });
          return;
        }

        // Apply deletions to config
        const deletedFields = message.deletedFields || {};
        Object.keys(deletedFields).forEach((field) => {
          scraperState.config.deletedFields[field] = true;
        });

        // Clear suggested fields since they're now applied
        delete scraperState.config.suggestedDeletedFields;

        sendResponse({ success: true });
      } catch (error) {
        logger.error("Failed to apply scraper deletions:", error);
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    })();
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
          logger.error(`Failed to connect to MCP Host: [${error.code}] ${error.message}`);

          // Log additional context based on error code
          if (error.code === "MCP_HOST_NOT_FOUND") {
            logger.error("This error indicates the MCP Host is not running or not accessible.");
            logger.error(
              "Make sure the MCP Host is started and listening on the correct WebSocket port.",
            );
          }

          // Send the structured error back to the UI
          sendResponse({
            success: false,
            error: error, // Pass the entire error object
          });
        } else {
          // Handle legacy or unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          logger.error("Failed to connect to MCP Host:", errorMessage);

          // Send the error back to the UI
          sendResponse({
            success: false,
            error: {
              code: "MCP_UNKNOWN_ERROR",
              message: errorMessage,
            },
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
        { timeout: 1000 }, // Very short timeout for validation
      )
      .then((response) => {
        const isValid = response && (response.result !== undefined || response.error === undefined);
        logger.info("MCP connection validation result:", isValid);
        sendResponse({
          success: isValid,
          timestamp: isValid ? Date.now() : null,
        });
      })
      .catch((error) => {
        // logger.warning("MCP connection validation failed:", error);
        sendResponse({
          success: false,
          reason: error.message,
          timestamp: null,
        });
      });

    return true; // Indicate async response
  }

  if (message.type === "runNpmScript") {
    // Run npm script in the specified project directory
    // NOTE: This feature is not supported in Chrome Extension service workers
    // as Node.js modules (child_process, util) are not available in browser environment
    logger.error("runNpmScript is not supported in Chrome Extension environment");
    sendResponse({
      success: false,
      error: "runNpmScript is not supported in Chrome Extension environment",
      scriptName: message.scriptName,
    });
    return false;
  }

  // Handle scheduler messages
  if (SchedulerMessageHandlers.isSchedulerMessage(message)) {
    logger.info("[Background] Processing scheduler message:", message.type);
    SchedulerMessageHandlers.handleMessage(message, _sender, sendResponse);
    return true; // Indicate async response
  }

  return false;
});

// Listen for external messages from web pages
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  logger.info("[Background] Received external message:", message.type, "from:", sender.url);

  // Handle auth-related external messages
  if (message.type === "EXTENSION_LOGIN_SUCCESS") {
    logger.info("[Background] Processing external login success message");
    handleExternalAuthMessage(message, sender)
      .then((response) => {
        logger.info("[Background] External auth message response:", response);
        sendResponse(response);
      })
      .catch((error) => {
        logger.error("[Background] External auth message handler error:", error);
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      });
    return true; // Indicate async response
  }

  // Unknown external message type
  logger.info("[Background] Unknown external message type:", message.type);
  sendResponse({ success: false, error: "Unknown external message type" });
  return false;
});

// Setup connection listener for long-lived connections (e.g., side panel)
chrome.runtime.onConnect.addListener((port) => {
  logger.info("[Background] onConnect", port.name);
  if (port.name === "side-panel-connection") {
    currentPort = port;
    setSidePanelPort(port);

    port.onMessage.addListener(async (message) => {
      try {
        switch (message.type) {
          case "heartbeat":
            // Acknowledge heartbeat
            port.postMessage({ type: "heartbeat_ack" });
            break;

          case "new_task": {
            if (!message.task) {
              return port.postMessage({ type: "error", error: t("bg_cmd_newTask_noTask") });
            }
            if (!message.tabId) {
              return port.postMessage({ type: "error", error: t("bg_errors_noTabId") });
            }

            logger.info("new_task", message.tabId, message.task);
            logger.info("[AgentTab] new_task tab state", {
              tabId: message.tabId,
              selectedTabId: message.selectedTabId,
              selectedTabIds: message.selectedTabIds,
              willSwitchTab: !!message.selectedTabId,
            });

            await browserContext.switchTab(message.tabId);
            // Switch to selected tab if provided (Agent mode)

            // Add context from multiple selected tabs if provided, or current tab if none selected
            if (message.selectedTabIds && message.selectedTabIds.length > 0) {
              // Process all tabs in parallel for better performance
              const tabContentPromises = message.selectedTabIds.map(async (tabId: number) => {
                try {
                  const extractedContent = await extractMainContent(tabId, {
                    format: "text",
                    maxLength: 10000,
                    includeMetadata: true,
                  });

                  // Check if content is meaningful
                  if (!extractedContent.content || extractedContent.content.trim().length < 50) {
                    logger.info(
                      `No meaningful content found on tab ${tabId}: ${extractedContent.title}`,
                    );
                    return `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n[Page content could not be extracted or is too short]\n\n---\n\n`;
                  } else {
                    return `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n${extractedContent.content}\n\n---\n\n`;
                  }
                } catch (error) {
                  logger.info(`Failed to get content from tab ${tabId}:`, error);
                  return `# Tab ${tabId}\n[Failed to load content: ${error instanceof Error ? error.message : "Unknown error"}]\n\n---\n\n`;
                }
              });

              const contextMessages = await Promise.all(tabContentPromises);

              if (contextMessages.length > 0) {
                const combinedContext = contextMessages.join("");
                // Add context to the task
                message.task = `Context from selected tabs:\n\n${combinedContext}\n\nTask: ${message.task}`;
              }
            } else {
              // No tabs selected, add current tab content as context
              try {
                const extractedContent = await extractMainContent(message.tabId, {
                  format: "text",
                  maxLength: 10000,
                  includeMetadata: true,
                });

                // Check if content is meaningful
                if (!extractedContent.content || extractedContent.content.trim().length < 50) {
                  logger.info(
                    `No meaningful content found on current tab ${message.tabId}: ${extractedContent.title}`,
                  );
                  const currentTabContext = `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n[Page content could not be extracted or is too short]\n\n---\n\n`;
                  message.task = `Context from current tab:\n\n${currentTabContext}\n\nTask: ${message.task}`;
                } else {
                  const currentTabContext = `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n${extractedContent.content}\n\n---\n\n`;
                  message.task = `Context from current tab:\n\n${currentTabContext}\n\nTask: ${message.task}`;
                }
              } catch (error) {
                logger.info(`Failed to get content from current tab ${message.tabId}:`, error);
                // Continue without context if current tab content fails
              }
            }

            currentExecutor = await setupExecutor(message.taskId, message.task, browserContext);
            subscribeToExecutorEvents(currentExecutor);

            const result = await currentExecutor.execute();
            logger.info("new_task execution result", message.tabId, result);
            break;
          }

          case "follow_up_task": {
            if (!message.task) {
              return port.postMessage({ type: "error", error: t("bg_cmd_followUpTask_noTask") });
            }
            if (!message.tabId) {
              return port.postMessage({ type: "error", error: t("bg_errors_noTabId") });
            }

            logger.info("follow_up_task", message.tabId, message.task);
            logger.info("[AgentTab] follow_up_task tab state", {
              tabId: message.tabId,
              selectedTabId: message.selectedTabId,
              willSwitchTab: !!message.selectedTabId,
            });

            // Switch to selected tab if provided (Agent mode)
            if (message.selectedTabId) {
              logger.info(
                "[AgentTab] Switching to selectedTabId (follow_up)",
                message.selectedTabId,
              );
              await browserContext.switchTab(message.selectedTabId);
            }

            // Add context from multiple selected tabs if provided, or current tab if none selected
            if (message.selectedTabIds && message.selectedTabIds.length > 0) {
              // Process all tabs in parallel for better performance
              const tabContentPromises = message.selectedTabIds.map(async (tabId: number) => {
                try {
                  const extractedContent = await extractMainContent(tabId, {
                    format: "markdown",
                    maxLength: 10000,
                    includeMetadata: true,
                  });

                  // Check if content is meaningful
                  if (!extractedContent.content || extractedContent.content.trim().length < 50) {
                    logger.info(
                      `No meaningful content found on tab ${tabId}: ${extractedContent.title}`,
                    );
                    return `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n[Page content could not be extracted or is too short]\n\n---\n\n`;
                  } else {
                    return `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n${extractedContent.content}\n\n---\n\n`;
                  }
                } catch (error) {
                  logger.info(`Failed to get content from tab ${tabId}:`, error);
                  return `# Tab ${tabId}\n[Failed to load content: ${error instanceof Error ? error.message : "Unknown error"}]\n\n---\n\n`;
                }
              });

              const contextMessages = await Promise.all(tabContentPromises);

              if (contextMessages.length > 0) {
                const combinedContext = contextMessages.join("");
                // Add context to the task
                message.task = `Context from selected tabs:\n\n${combinedContext}\n\nTask: ${message.task}`;
              }
            } else {
              // No tabs selected, add current tab content as context
              try {
                const extractedContent = await extractMainContent(message.tabId, {
                  format: "markdown",
                  maxLength: 10000,
                  includeMetadata: true,
                });

                // Check if content is meaningful
                if (!extractedContent.content || extractedContent.content.trim().length < 50) {
                  logger.info(
                    `No meaningful content found on current tab ${message.tabId}: ${extractedContent.title}`,
                  );
                  const currentTabContext = `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n[Page content could not be extracted or is too short]\n\n---\n\n`;
                  message.task = `Context from current tab:\n\n${currentTabContext}\n\nTask: ${message.task}`;
                } else {
                  const currentTabContext = `# ${extractedContent.title}\nURL: ${extractedContent.url}\n\n${extractedContent.content}\n\n---\n\n`;
                  message.task = `Context from current tab:\n\n${currentTabContext}\n\nTask: ${message.task}`;
                }
              } catch (error) {
                logger.info(`Failed to get content from current tab ${message.tabId}:`, error);
                // Continue without context if current tab content fails
              }
            }

            // If executor exists, add follow-up task
            if (currentExecutor) {
              currentExecutor.addFollowUpTask(message.task);
              // Re-subscribe to events in case the previous subscription was cleaned up
              subscribeToExecutorEvents(currentExecutor);
              const result = await currentExecutor.execute();
              logger.info("follow_up_task execution result", message.tabId, result);
            } else {
              // Executor was cleaned up (likely due to service worker restart)
              // Gracefully handle by treating as a new task instead of erroring
              logger.info("follow_up_task: executor was cleaned up, treating as new_task instead");
              currentExecutor = await setupExecutor(message.taskId, message.task, browserContext);
              subscribeToExecutorEvents(currentExecutor);
              const result = await currentExecutor.execute();
              logger.info("follow_up_task (as new_task) execution result", message.tabId, result);
            }
            break;
          }

          case "cancel_task": {
            // Try to cancel the interactive chat executor if it is actively running
            if (currentExecutor && !currentExecutor.context.stopped) {
              await currentExecutor.cancel();
              port.postMessage({ type: "cancel_task_result", success: true, source: "chat" });
              break;
            }

            // Fall through to scheduler cancel (covers scheduler jobs and stale executors)
            if (isSchedulerInitialized()) {
              const schedulerService = getSchedulerService();
              const cancelled = await schedulerService.cancelCurrentExecution();
              if (cancelled) {
                port.postMessage({
                  type: "cancel_task_result",
                  success: true,
                  source: "scheduler",
                });
                break;
              }
            }

            port.postMessage({
              type: "cancel_task_result",
              success: false,
              error: t("bg_errors_noRunningTask"),
            });
            break;
          }

          case "resume_task": {
            if (!currentExecutor) {
              return port.postMessage({ type: "error", error: t("bg_cmd_resumeTask_noTask") });
            }
            await currentExecutor.resume();
            return port.postMessage({ type: "success" });
          }

          case "pause_task": {
            if (!currentExecutor) {
              return port.postMessage({ type: "error", error: t("bg_errors_noRunningTask") });
            }
            await currentExecutor.pause();
            return port.postMessage({ type: "success" });
          }

          case "screenshot": {
            if (!message.tabId) {
              return port.postMessage({ type: "error", error: t("bg_errors_noTabId") });
            }
            const page = await browserContext.switchTab(message.tabId);
            const screenshot = await page.takeScreenshot();
            logger.info("screenshot", message.tabId, screenshot);
            return port.postMessage({ type: "success", screenshot });
          }

          case "state": {
            try {
              const browserState = await browserContext.getState(true);
              const elementsText = browserState.elementTree.clickableElementsToString(
                DEFAULT_AGENT_OPTIONS.includeAttributes,
              );

              logger.info("state", browserState);
              logger.info("interactive elements", elementsText);
              return port.postMessage({ type: "success", msg: t("bg_cmd_state_printed") });
            } catch (error) {
              logger.error("Failed to get state:", error);
              return port.postMessage({ type: "error", error: t("bg_cmd_state_failed") });
            }
          }

          case "nohighlight": {
            const page = await browserContext.getCurrentPage();
            await page.removeHighlight();
            return port.postMessage({ type: "success", msg: t("bg_cmd_nohighlight_ok") });
          }

          case "inject_scraper_script": {
            try {
              if (!message.tabId) {
                return port.postMessage({
                  type: "error",
                  error: "Tab ID is required",
                });
              }
              await injectScraperScripts(message.tabId);
              return port.postMessage({ type: "success" });
            } catch (error) {
              logger.error("Failed to inject scraper script:", error);
              return port.postMessage({
                type: "error",
                error: error instanceof Error ? error.message : "Failed to inject scraper script",
              });
            }
          }

          case "get_page_content": {
            logger.info("get_page_content", message.tabId, message.requestId);
            try {
              if (!message.tabId) {
                return port.postMessage({
                  type: "error",
                  error: t("bg_errors_noTabId"),
                  requestId: message.requestId,
                });
              }

              // For YouTube video pages, use transcript instead of Readability
              const tab = await chrome.tabs.get(message.tabId);
              if (tab.url && isYouTubeVideoPage(tab.url)) {
                try {
                  const transcriptData = await getYouTubeTranscriptData(message.tabId);
                  logger.info("get_page_content (YouTube transcript)", transcriptData.title);
                  return port.postMessage({
                    type: "page_content",
                    tabId: message.tabId,
                    content: transcriptData.content,
                    title: transcriptData.title,
                    url: transcriptData.url,
                    sourceType: transcriptData.sourceType,
                    segments: transcriptData.segments,
                    requestId: message.requestId,
                  });
                } catch (transcriptError) {
                  logger.warn(
                    "YouTube transcript extraction failed, falling back to Readability:",
                    transcriptError,
                  );
                  // Fall through to normal extraction below
                }
              }

              // Use the existing extractMainContent method for cleaner, readable content
              const extractedContent = await extractMainContent(message.tabId, {
                format: "text",
                maxLength: 50000,
                includeMetadata: true,
              });
              logger.info("get_page_content", extractedContent);
              return port.postMessage({
                type: "page_content",
                tabId: message.tabId,
                content: extractedContent.content,
                title: extractedContent.title,
                url: extractedContent.url,
                sourceType: "webpage",
                requestId: message.requestId,
              });
            } catch (error) {
              logger.error("Failed to get page content:", error);
              return port.postMessage({
                type: "error",
                error: "Failed to get page content",
                requestId: message.requestId,
              });
            }
          }

          case "speech_to_text": {
            try {
              if (!message.audio) {
                return port.postMessage({
                  type: "speech_to_text_error",
                  error: t("bg_cmd_stt_noAudioData"),
                });
              }

              logger.info("Processing speech-to-text request...");

              // Get all providers for speech-to-text service
              const providers = await llmProviderStore.getAllProviders();

              // Create speech-to-text service with all providers
              const speechToTextService = await SpeechToTextService.create(providers);

              // Extract base64 audio data (remove data URL prefix if present)
              let base64Audio = message.audio;
              if (base64Audio.startsWith("data:")) {
                base64Audio = base64Audio.split(",")[1];
              }

              // Transcribe audio
              const transcribedText = await speechToTextService.transcribeAudio(base64Audio);

              logger.info("Speech-to-text completed successfully");
              return port.postMessage({
                type: "speech_to_text_result",
                text: transcribedText,
              });
            } catch (error) {
              logger.error("Speech-to-text failed:", error);
              return port.postMessage({
                type: "speech_to_text_error",
                error: error instanceof Error ? error.message : t("bg_cmd_stt_failed"),
              });
            }
          }

          case "replay": {
            if (!message.tabId) {
              return port.postMessage({ type: "error", error: t("bg_errors_noTabId") });
            }
            if (!message.taskId) {
              return port.postMessage({ type: "error", error: t("bg_errors_noTaskId") });
            }
            if (!message.historySessionId) {
              return port.postMessage({ type: "error", error: t("bg_cmd_replay_noHistory") });
            }
            logger.info("replay", message.tabId, message.taskId, message.historySessionId);

            try {
              // Switch to the specified tab
              await browserContext.switchTab(message.tabId);
              // Setup executor with the new taskId and a dummy task description
              currentExecutor = await setupExecutor(message.taskId, message.task, browserContext);
              subscribeToExecutorEvents(currentExecutor);

              // Run replayHistory with the history session ID
              const result = await currentExecutor.replayHistory(message.historySessionId);
              logger.debug("replay execution result", message.tabId, result);
            } catch (error) {
              logger.error("Replay failed:", error);
              return port.postMessage({
                type: "error",
                error: error instanceof Error ? error.message : t("bg_cmd_replay_failed"),
              });
            }
            break;
          }

          default:
            return port.postMessage({
              type: "error",
              error: t("errors_cmd_unknown", [message.type]),
            });
        }
      } catch (error) {
        console.error("Error handling port message:", error);
        port.postMessage({
          type: "error",
          error: error instanceof Error ? error.message : t("errors_unknown"),
        });
      }
    });

    port.onDisconnect.addListener(() => {
      currentPort = null;
      setSidePanelPort(null);
      currentExecutor?.cancel();
    });
  }
});

async function setupExecutor(taskId: string, task: string, browserContext: BrowserContext) {
  logger.info("setupExecutor", taskId, task);
  // Clean up any legacy validator settings for backward compatibility
  await agentModelStore.cleanupLegacyValidatorSettings();

  // Use ModelConfigurationService to ensure all required models are configured
  await modelConfigurationService.ensureRequiredModels();

  // Check if any models are configured
  const hasConfiguredModels = await modelConfigurationService.hasAnyConfiguredModels();
  if (!hasConfiguredModels) {
    throw new Error(t("bg_setup_noApiKeys"));
  }

  // Get all providers and agent models for validation
  const providers = await llmProviderStore.getAllProviders();
  const agentModels = await agentModelStore.getAllAgentModels();

  // Get Navigator model (should exist after ensureRequiredModels)
  const navigatorModel = agentModels[AgentNameEnum.Navigator];
  if (!navigatorModel) {
    throw new Error("Navigator model not configured");
  }

  // verify if every provider used in the agent models exists in the providers
  for (const agentModel of Object.values(agentModels)) {
    if (!providers[agentModel.provider]) {
      throw new Error(t("bg_setup_noProvider", [agentModel.provider]));
    }
  }

  if (!navigatorModel) {
    throw new Error(t("bg_setup_noNavigatorModel"));
  }
  const navigatorProviderConfig = providers[navigatorModel.provider];
  logger.info("navigatorProviderConfig", navigatorProviderConfig);
  const navigatorLLM = await createChatModel(
    navigatorProviderConfig,
    navigatorModel,
    UseCaseEnum.Navigator,
  );

  let plannerLLM: OpenAIClient | null = null;
  const plannerModel = agentModels[AgentNameEnum.Planner];
  if (plannerModel) {
    const plannerProviderConfig = providers[plannerModel.provider];
    logger.info("plannerProviderConfig", plannerProviderConfig);
    plannerLLM = await createChatModel(plannerProviderConfig, plannerModel, UseCaseEnum.Planner);
  }

  // Apply firewall settings to browser context
  const firewall = await firewallStore.getFirewall();
  if (firewall.enabled) {
    browserContext.updateConfig({
      allowedUrls: firewall.allowList,
      deniedUrls: firewall.denyList,
    });
  } else {
    browserContext.updateConfig({
      allowedUrls: [],
      deniedUrls: [],
    });
  }

  const generalSettings = await generalSettingsStore.getSettings();
  browserContext.updateConfig({
    minimumWaitPageLoadTime: generalSettings.minWaitPageLoad / 1000.0,
    displayHighlights: generalSettings.displayHighlights,
    homePageUrl: generalSettings.homePageUrl || DEFAULT_GENERAL_SETTINGS.homePageUrl,
  });

  const executor = new Executor(task, taskId, browserContext, navigatorLLM, {
    plannerClient: plannerLLM ?? navigatorLLM,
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
      planningInterval: generalSettings.planningInterval,
    },
    generalSettings: generalSettings,
  });

  return executor;
}

// Update subscribeToExecutorEvents to use port
async function subscribeToExecutorEvents(executor: Executor) {
  // Clear previous event listeners to prevent multiple subscriptions
  executor.clearExecutionEvents();

  // Subscribe to new events
  executor.subscribeExecutionEvents(async (event) => {
    try {
      if (currentPort) {
        currentPort.postMessage(event);
      }
    } catch (error) {
      logger.error("Failed to send message to side panel:", error);
    }

    if (
      event.state === ExecutionState.TASK_OK ||
      event.state === ExecutionState.TASK_FAIL ||
      event.state === ExecutionState.TASK_CANCEL
    ) {
      await currentExecutor?.cleanup();
      currentExecutor = null;
    }
  });
}
