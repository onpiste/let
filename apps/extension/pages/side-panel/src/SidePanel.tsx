import "./SidePanel.css";
import { t } from "@onpiste/i18n";
import { createLogger } from "@onpiste/logger";
import type { FavoritePrompt } from "@onpiste/storage";
import {
  Actors,
  agentModelStore,
  type ChatAgentStepHistory,
  type ChatSession,
  chatHistoryStore,
  extensionAuthStore,
  generalSettingsStore,
  type Message,
  type TaskMetrics,
  usageSyncService,
} from "@onpiste/storage";
import { CustomCommandService } from "@onpiste/storage/lib/services/customCommandService";
import { useCallback, useEffect, useRef, useState } from "react";
import ChatControls from "./components/ChatControls";
import FeedbackDialog from "./components/FeedbackDialog";
import HistoryDrawer from "./components/HistoryDrawer";
import LoadingState from "./components/LoadingState";
import MessageArea from "./components/MessageArea";
import type { ChainStep } from "./components/MessageList";
import QuickStart from "./components/QuickStart";
import { ScraperMode } from "./components/ScraperMode";
import SidePanelHeader from "./components/SidePanelHeader";
import { useToast } from "./components/Toast";
import WelcomeView from "./components/WelcomeView";
import { useAskMode } from "./hooks/useAskMode";
import { useAudioRecording } from "./hooks/useAudioRecording";
import { useAuth } from "./hooks/useAuth";
import { useChatSessions } from "./hooks/useChatSessions";
import { useConnection } from "./hooks/useConnection";
import useDarkMode from "./hooks/useDarkMode";
import { useFavoritePrompts } from "./hooks/useFavoritePrompts";
import { useLogseqSync } from "./hooks/useLogseqSync";
import { useNotionSync } from "./hooks/useNotionSync";
import { usePageSummary } from "./hooks/usePageSummary";
import { type AgentEvent, ExecutionState } from "./types/event";
import type { Mode } from "./types/mode";
import type { TabReference } from "./types/tab";
import { downloadFile, downloadScreenshot, generateShareImage } from "./utils/export";
import {
  addNavigatorActionStep,
  addNavigatorStep,
  addPlannerStep,
  addPlannerStepThinking,
  applyMetricsToLastSystemMessage,
  createTabReference,
  filterReplaceProgressMessage,
  getOptionalNoteFromMatch,
  LOGSEQ_CMD_REGEX,
  markLastNavigatorActionFailed,
  NOTION_CMD_REGEX,
  PROGRESS_MESSAGE,
  parseReplayCommand,
  removeActiveNavigatorSteps,
  removeActivePlannerSteps,
  SCRAPER_CMD_REGEX,
  updateLastNavigatorActionStep,
  updateLastNavigatorStepOnly,
  updateLastPlannerStep,
} from "./utils/sidePanelHelpers";

const logger = createLogger("SidePanel");

const YOUTUBE_HOSTS = new Set(["www.youtube.com", "youtube.com", "m.youtube.com"]);

function isYouTubeVideoUrl(url?: string): boolean {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    if (!YOUTUBE_HOSTS.has(parsed.hostname)) {
      return false;
    }

    return parsed.pathname === "/watch" || parsed.pathname.startsWith("/shorts/");
  } catch {
    return false;
  }
}

function isTranscriptContent(content: string): boolean {
  return content.startsWith("Video Title: ") && content.includes("\n\nTranscript:\n");
}

function sanitizeFilename(title: string): string {
  const sanitized = Array.from(title.trim())
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && !/[<>:"/\\|?*]/.test(char);
    })
    .join("");

  return sanitized.replace(/\s+/g, " ").slice(0, 120);
}

function buildTranscriptFilename(title: string): string {
  const sanitizedTitle = sanitizeFilename(title);
  return `${sanitizedTitle || "youtube-transcript"}.txt`;
}

const SidePanel = () => {
  const { isAuthenticated, login } = useAuth();

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputEnabled, setInputEnabled] = useState(true);
  const [showStopButton, setShowStopButton] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [isFollowUpMode, setIsFollowUpMode] = useState(false);
  const [isHistoricalSession, setIsHistoricalSession] = useState(false);
  const isDarkMode = useDarkMode();
  const [showMcpIcon, setShowMcpIcon] = useState(false);
  const [hasConfiguredModels, setHasConfiguredModels] = useState<boolean | null>(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayEnabled, setReplayEnabled] = useState(false);
  const [mode, setMode] = useState<Mode>("ask");
  const [currentTab, setCurrentTab] = useState<TabReference | undefined>();
  const [currentUrl, setCurrentUrl] = useState<string>("");
  const [lastSummaryUrl, setLastSummaryUrl] = useState<string>("");
  const [showFeedbackDialog, setShowFeedbackDialog] = useState(false);
  const [_currentSession, setCurrentSession] = useState<ChatSession | null>(null);
  const [_agentStepHistory, setAgentStepHistory] = useState<ChatAgentStepHistory | null>(null);
  const [isDownloadingTranscript, setIsDownloadingTranscript] = useState(false);

  // Chain of Thought steps for unified Navigator and Planner display
  const [chainOfThoughtSteps, setChainOfThoughtSteps] = useState<ChainStep[]>([]);
  const { addToast, ToastContainer } = useToast();
  const sessionIdRef = useRef<string | null>(null);
  const isReplayingRef = useRef<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const setInputTextRef = useRef<((text: string) => void) | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const suppressAutoSummaryRef = useRef<boolean>(false);
  const cancelAutoSummaryRef = useRef<() => void>(() => {});

  // Append message helper
  const appendMessage = (newMessage: Message, sessionId?: string | null) => {
    const isProgress = newMessage.content === PROGRESS_MESSAGE;

    setMessages((prev) => [...filterReplaceProgressMessage(prev, PROGRESS_MESSAGE), newMessage]);

    const effectiveSessionId = sessionId !== undefined ? sessionId : sessionIdRef.current;

    if (effectiveSessionId && !isProgress) {
      chatHistoryStore
        .addMessage(effectiveSessionId, newMessage)
        .catch((err) => console.error("Failed to save message to history:", err));
    }
  };

  // Setup connection hook
  const { setupConnection, stopConnection, sendMessage, isConnected, requestPageContent } =
    useConnection({
      onTaskState: handleTaskState,
      onMessage: appendMessage,
      onInputEnabled: setInputEnabled,
      onShowStopButton: setShowStopButton,
      onProcessingSpeech: (processing) => audioRecording.setIsProcessingSpeech(processing),
      onInputText: (text) => {
        if (setInputTextRef.current) {
          setInputTextRef.current(text);
        }
      },
    });

  const prepareSchedulerTask = useCallback(
    async (payload: {
      task?: string;
      tabId?: number;
      selectedTabIds?: number[];
      jobId?: string;
    }) => {
      const task = payload.task?.trim();
      if (!task) {
        return;
      }

      suppressAutoSummaryRef.current = true;
      cancelAutoSummaryRef.current();

      setMode("agent");
      setMessages([]);
      setCurrentSessionId(null);
      sessionIdRef.current = null;
      setIsFollowUpMode(false);
      setIsHistoricalSession(false);
      setIsReplaying(false);
      isReplayingRef.current = false;
      setInputEnabled(false);
      setShowStopButton(true);

      stopConnection();

      let activeTabId = payload.tabId;
      if (!activeTabId) {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        activeTabId = tabs[0]?.id;
      }

      if (!activeTabId) {
        appendMessage({
          actor: Actors.SYSTEM,
          content: "No active tab found for scheduled job",
          timestamp: Date.now(),
        });
        setInputEnabled(true);
        setShowStopButton(false);
        return;
      }

      const tab = await chrome.tabs.get(activeTabId);
      const sessionTitle = task.substring(0, 50) + (task.length > 50 ? "..." : "");
      const newSession = await chatHistoryStore.createSession(sessionTitle, tab?.url);

      const sessionId = newSession.id;
      setCurrentSessionId(sessionId);
      sessionIdRef.current = sessionId;

      appendMessage(
        {
          actor: Actors.USER,
          content: task,
          timestamp: Date.now(),
        },
        sessionId,
      );

      if (payload.selectedTabIds && payload.selectedTabIds.length > 0) {
        const tabInfos = await Promise.all(
          payload.selectedTabIds.map(async (tabId) => {
            try {
              return await chrome.tabs.get(tabId);
            } catch {
              return null;
            }
          }),
        );

        tabInfos.forEach((tabInfo) => {
          if (!tabInfo?.id || !tabInfo.url) {
            return;
          }
          appendMessage(
            {
              actor: Actors.SYSTEM,
              content: `Selected tab: ${tabInfo.title || "Untitled"} (${tabInfo.url})`,
              timestamp: Date.now(),
            },
            sessionId,
          );
        });
      }

      if (!isConnected()) {
        setupConnection();
      }
    },
    [appendMessage, isConnected, setupConnection, stopConnection],
  );

  useEffect(() => {
    const handleSchedulerMessage = (
      message: any,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response?: any) => void,
    ) => {
      if (!message || message.type !== "SCHEDULER_PREPARE_TASK") {
        return false;
      }

      void (async () => {
        try {
          await prepareSchedulerTask(message);
          sendResponse({ success: true });
        } catch (error) {
          console.error("Failed to prepare scheduler task", error);
          sendResponse({ success: false, error: String(error) });
        }
      })();

      return true;
    };

    chrome.runtime.onMessage.addListener(handleSchedulerMessage);
    return () => chrome.runtime.onMessage.removeListener(handleSchedulerMessage);
  }, [prepareSchedulerTask]);

  // Setup audio recording hook
  const audioRecording = useAudioRecording({
    onMessage: appendMessage,
    setupConnection,
    sendMessage,
  });

  // Setup integration sync hooks
  const { handleNotionSync } = useNotionSync({
    messages,
    sessionId: sessionIdRef.current,
    appendMessage,
  });
  const { handleLogseqSync } = useLogseqSync({
    messages,
    sessionId: sessionIdRef.current,
    appendMessage,
  });

  // Setup page summary hook
  const pageSummary = usePageSummary({
    currentSessionId,
    onMessage: appendMessage,
    setMessages,
    setupConnection,
    requestPageContent,
    onError: () => {
      // Clear failed URL record to allow retry on next page change
      setLastSummaryUrl("");
    },
  });

  cancelAutoSummaryRef.current = () => {
    if (pageSummary.isGeneratingSummary) {
      pageSummary.cancelSummary();
    }
    pageSummary.setSummaryGenerated(false);
    pageSummary.setPageContent("");
    setLastSummaryUrl("");
  };

  // Setup ask mode hook
  const askMode = useAskMode({
    currentSessionId,
    isFollowUpMode,
    pageContent: pageSummary.pageContent,
    onMessage: appendMessage,
    onSessionCreated: (sessionId: string) => {
      setCurrentSessionId(sessionId);
      sessionIdRef.current = sessionId;
    },
    setMessages,
    setPageContent: pageSummary.setPageContent,
    setupConnection,
    requestPageContent,
  });

  // Setup chat sessions hook
  const sessions = useChatSessions({
    onSessionChange: (sessionId, newMessages, isHistorical) => {
      setCurrentSessionId(sessionId);
      sessionIdRef.current = sessionId ?? null;
      setMessages(newMessages);
      // In Ask mode, allow continuing the conversation even for historical sessions
      if (mode === "ask" && sessionId && newMessages.length > 0) {
        setIsFollowUpMode(true);
        setIsHistoricalSession(false);
        setInputEnabled(true);
      } else {
        setIsFollowUpMode(false);
        setIsHistoricalSession(isHistorical);
      }
    },
  });

  // Setup favorite prompts hook
  const favorites = useFavoritePrompts();

  // Load general settings for MCP icon visibility and AI features
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await generalSettingsStore.getSettings();
        setShowMcpIcon(settings.showMcpIconInSidepanel);
        logger.info("Loaded side panel settings", {
          mode,
          enableAutoSummary: settings.enableAutoSummary,
          summaryGenerated: pageSummary.summaryGenerated,
          suppressAutoSummary: suppressAutoSummaryRef.current,
        });

        // Auto-generate summary if enabled
        if (
          settings.enableAutoSummary &&
          mode === "ask" &&
          !pageSummary.summaryGenerated &&
          !suppressAutoSummaryRef.current
        ) {
          logger.info("Triggering auto summary from initial settings load", {
            mode,
            reason: "settings-load",
          });
          await pageSummary.generatePageSummary(settings.customSummaryPrompt);
        }
      } catch (error) {
        console.error("Failed to load general settings:", error);
      }
    };
    loadSettings();

    // Listen for settings changes
    const unsubscribe = generalSettingsStore.subscribe(() => {
      loadSettings().catch((error) => {
        console.error("Failed to reload general settings:", error);
      });
    });

    return unsubscribe;
  }, [mode, pageSummary.summaryGenerated]);
  const updateCurrentTab = async () => {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabRef = createTabReference(tabs[0]);
      if (tabRef) {
        setCurrentTab(tabRef);
      }
    } catch (error) {
      console.error("Failed to get current tab:", error);
    }
  };

  const handlePageChange = async () => {
    try {
      logger.info("handlePageChange start", {
        mode,
        currentUrl,
        lastSummaryUrl,
        summaryGenerated: pageSummary.summaryGenerated,
      });
      // Get current tab URL
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab?.url) {
        logger.info("handlePageChange skipped because active tab has no URL");
        return;
      }

      const newUrl = tab.url;

      // Only proceed if URL has changed and we're in Ask mode
      if (newUrl === currentUrl || mode !== "ask") {
        logger.info("handlePageChange skipped", {
          reason: newUrl === currentUrl ? "same-url" : "mode-not-ask",
          newUrl,
          currentUrl,
          mode,
        });
        return;
      }

      setCurrentUrl(newUrl);
      logger.info("Detected page change for auto summary", { newUrl });

      // Check if we already generated summary for this URL successfully
      // Allow retry if previous attempt failed (summaryGenerated is false)
      if (newUrl === lastSummaryUrl && pageSummary.summaryGenerated) {
        logger.info("Skipping auto summary because URL already summarized", { newUrl });
        return;
      }

      // Cancel any ongoing summary generation before starting a new one
      if (pageSummary.isGeneratingSummary) {
        logger.info("Cancelling in-flight summary before handling new page", { newUrl });
        pageSummary.cancelSummary();
      }

      // Clear previous debounce timer
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        logger.info("Cleared existing auto summary debounce timer", { newUrl });
      }

      // Set up debounced summary generation
      logger.info("Scheduling auto summary debounce", {
        newUrl,
        debounceMs: 1000,
      });
      debounceTimerRef.current = window.setTimeout(async () => {
        try {
          logger.info("Auto summary debounce fired", { newUrl });
          const settings = await generalSettingsStore.getSettings();
          if (settings.enableAutoSummary) {
            // Reset summary state for new page
            pageSummary.setSummaryGenerated(false);
            pageSummary.setPageContent("");

            // Generate summary for new page
            logger.info("Triggering auto summary from page change", {
              newUrl,
              reason: "page-change",
            });
            await pageSummary.generatePageSummary(settings.customSummaryPrompt);
            // Only set lastSummaryUrl after successful generation
            setLastSummaryUrl(newUrl);
            logger.info("Auto summary completed for page change", { newUrl });
          } else {
            logger.info("Auto summary debounce fired but feature is disabled", { newUrl });
          }
        } catch (error) {
          console.error("Failed to generate auto summary on page change:", error);
          // Don't set lastSummaryUrl on error to allow retry
        }
      }, 1000); // 1 second debounce
    } catch (error) {
      console.error("Failed to handle page change:", error);
    }
  };
  const handleTabUpdate = (_tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
    if (changeInfo.url) {
      handlePageChange();
    }
    updateCurrentTab();
  };

  // Listen for tab activation - handle context refresh in Ask mode
  const handleTabActivated = async () => {
    try {
      logger.info("handleTabActivated start", {
        mode,
        currentUrl,
        lastSummaryUrl,
      });
      // Get the newly activated tab
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab?.url) {
        logger.info("handleTabActivated found no active tab URL");
        updateCurrentTab();
        return;
      }

      const newUrl = tab.url;

      // Only do special handling in Ask mode when URL changes
      if (mode === "ask" && newUrl !== currentUrl) {
        logger.info("Handling activated tab URL change", { newUrl, previousUrl: currentUrl });
        // Cancel any ongoing requests
        askMode.cancelAskQuestion();
        if (pageSummary.isGeneratingSummary) {
          logger.info("Cancelling in-flight summary due to tab activation", { newUrl });
          pageSummary.cancelSummary();
        }

        // Clear any pending debounce timer
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
          logger.info("Cleared pending debounce on tab activation", { newUrl });
        }

        // Check if there's an existing session for this URL
        const existingSession = await chatHistoryStore.findMostRecentSessionByUrl(newUrl);
        logger.info("Checked existing session for activated tab", {
          newUrl,
          foundExistingSession: Boolean(existingSession && existingSession.messages.length > 0),
        });

        if (existingSession && existingSession.messages.length > 0) {
          // Found existing session - load it and allow continuing conversation
          stopConnection();

          setMessages(existingSession.messages);
          setCurrentSessionId(existingSession.id);
          sessionIdRef.current = existingSession.id;
          setIsHistoricalSession(false);
          setIsFollowUpMode(true);
          setInputEnabled(true);

          // Update URL tracking
          setCurrentUrl(newUrl);
          setLastSummaryUrl(newUrl);

          // Mark summary as already generated
          pageSummary.setSummaryGenerated(true);
          logger.info("Reused existing session for activated tab", {
            newUrl,
            sessionId: existingSession.id,
            messageCount: existingSession.messages.length,
          });

          // Extract page content from the first SYSTEM message if available
          const firstSystemMessage = existingSession.messages.find(
            (msg: Message) => msg.actor === Actors.SYSTEM,
          );
          if (firstSystemMessage?.content) {
            pageSummary.setPageContent(firstSystemMessage.content);
          }
        } else {
          // No existing session - reset context and generate new summary
          stopConnection();

          setMessages([]);
          setCurrentSessionId(null);
          sessionIdRef.current = null;
          setInputEnabled(true);
          setShowStopButton(false);
          setIsFollowUpMode(false);
          setIsHistoricalSession(false);

          // Reset summary-related states
          pageSummary.setSummaryGenerated(false);
          pageSummary.setPageContent("");
          setLastSummaryUrl("");

          // Update current URL
          setCurrentUrl(newUrl);

          // Trigger auto summary for the new tab
          try {
            const settings = await generalSettingsStore.getSettings();
            if (settings.enableAutoSummary) {
              logger.info("Triggering auto summary from tab activation", {
                newUrl,
                reason: "tab-activation",
              });
              await pageSummary.generatePageSummary(settings.customSummaryPrompt);
              // Only set lastSummaryUrl after successful generation
              setLastSummaryUrl(newUrl);
              logger.info("Auto summary completed for activated tab", { newUrl });
            } else {
              logger.info("Skipped auto summary on tab activation because feature is disabled", {
                newUrl,
              });
            }
          } catch (error) {
            console.error("Failed to generate auto summary on tab switch:", error);
            // Don't set lastSummaryUrl on error to allow retry
          }
        }
      } else {
        // Not in Ask mode or same URL - just handle page change normally
        handlePageChange();
      }

      updateCurrentTab();
    } catch (error) {
      console.error("Failed to handle tab activation:", error);
      updateCurrentTab();
    }
  };
  // Listen for page changes and auto-generate summary in Ask mode

  useEffect(() => {
    // Update current tab info

    updateCurrentTab();

    // Initial URL check
    handlePageChange();

    // Listen for tab updates

    chrome.tabs.onUpdated.addListener(handleTabUpdate);

    chrome.tabs.onActivated.addListener(handleTabActivated);

    // Listen for tab removal
    const handleTabRemoved = (_tabId: number) => {
      // This will be handled by ChatInput component now
    };

    chrome.tabs.onRemoved.addListener(handleTabRemoved);

    return () => {
      chrome.tabs.onUpdated.removeListener(handleTabUpdate);
      chrome.tabs.onActivated.removeListener(handleTabActivated);
      chrome.tabs.onRemoved.removeListener(handleTabRemoved);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [mode, currentUrl, lastSummaryUrl]);

  // Check if models are configured
  const checkModelConfiguration = async () => {
    try {
      // For authenticated users: if logged in, return true (gateway will provide defaults)
      const isAuthenticated = await extensionAuthStore.isTokenValid();
      if (isAuthenticated) {
        setHasConfiguredModels(true);
        return;
      }

      // For unauthenticated users: check if models are configured
      const configuredAgents = await agentModelStore.getConfiguredAgents();
      const hasAtLeastOneModel = configuredAgents.length > 0;
      setHasConfiguredModels(hasAtLeastOneModel);
    } catch (error) {
      console.error("Error checking model configuration:", error);
      setHasConfiguredModels(false);
    }
  };

  // Load general settings to check if replay is enabled
  const loadGeneralSettings = async () => {
    try {
      const settings = await generalSettingsStore.getSettings();
      setReplayEnabled(settings.replayHistoricalTasks);
    } catch (error) {
      console.error("Error loading general settings:", error);
      setReplayEnabled(false);
    }
  };

  const handleDownloadTranscript = useCallback(async () => {
    if (!currentTab?.id || !isYouTubeVideoUrl(currentTab.url)) {
      addToast("Open a YouTube video to download its transcript", "error");
      return;
    }

    setIsDownloadingTranscript(true);

    try {
      let transcriptContent = "";
      let transcriptTitle = currentTab.title || "youtube-transcript";

      if (currentUrl === currentTab.url && isTranscriptContent(pageSummary.pageContent)) {
        transcriptContent = pageSummary.pageContent;
      } else {
        if (!isConnected()) {
          setupConnection();
        }

        const pageData = await requestPageContent(currentTab.id);
        transcriptContent = pageData.content;
        transcriptTitle = pageData.title || transcriptTitle;
      }

      downloadFile(
        transcriptContent,
        buildTranscriptFilename(transcriptTitle),
        "text/plain;charset=utf-8",
      );
      addToast("Transcript download started", "success");
    } catch (error) {
      console.error("Failed to download transcript:", error);
      addToast(error instanceof Error ? error.message : "Failed to download transcript", "error");
    } finally {
      setIsDownloadingTranscript(false);
    }
  }, [
    addToast,
    currentTab,
    currentUrl,
    isConnected,
    pageSummary.pageContent,
    requestPageContent,
    setupConnection,
  ]);

  // Check model configuration on mount and re-check when the side panel becomes visible again
  useEffect(() => {
    // Initial check on mount
    checkModelConfiguration();
    loadGeneralSettings();

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkModelConfiguration();
        loadGeneralSettings();
      }
    };

    const handleFocus = () => {
      checkModelConfiguration();
      loadGeneralSettings();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  useEffect(() => {
    sessionIdRef.current = currentSessionId;
  }, [currentSessionId]);

  useEffect(() => {
    isReplayingRef.current = isReplaying;
  }, [isReplaying]);

  // Load session and agent history data for export
  useEffect(() => {
    const loadSessionData = async () => {
      if (!currentSessionId) {
        setCurrentSession(null);
        setAgentStepHistory(null);
        return;
      }

      try {
        const [session, history] = await Promise.all([
          chatHistoryStore.getSession(currentSessionId),
          chatHistoryStore.loadAgentStepHistory(currentSessionId),
        ]);
        setCurrentSession(session);
        setAgentStepHistory(history);
      } catch (error) {
        console.error("Failed to load session data:", error);
        setCurrentSession(null);
        setAgentStepHistory(null);
      }
    };

    void loadSessionData();
  }, [currentSessionId]);

  function handleTaskState(event: AgentEvent) {
    const { actor, state, timestamp, data } = event;
    const content = data?.details;
    let skip = true;
    let displayProgress = false;

    switch (actor) {
      case Actors.SYSTEM:
        switch (state) {
          case ExecutionState.TASK_START:
            setIsHistoricalSession(false);
            setChainOfThoughtSteps([]);
            setInputEnabled(false);
            setShowStopButton(true);
            break;
          case ExecutionState.TASK_OK:
            setIsFollowUpMode(true);
            setInputEnabled(true);
            setShowStopButton(false);
            setIsReplaying(false);
            suppressAutoSummaryRef.current = false;
            // Clear chain of thought steps when task completes
            setChainOfThoughtSteps([]);
            break;
          case ExecutionState.TASK_FAIL:
            setIsFollowUpMode(true);
            setInputEnabled(true);
            setShowStopButton(false);
            setIsReplaying(false);
            suppressAutoSummaryRef.current = false;
            // Clear chain of thought steps when task fails
            setChainOfThoughtSteps([]);
            skip = false;
            break;
          case ExecutionState.TASK_CANCEL:
            setIsFollowUpMode(false);
            setInputEnabled(true);
            setShowStopButton(false);
            setIsReplaying(false);
            suppressAutoSummaryRef.current = false;
            // Clear chain of thought steps when task is cancelled
            setChainOfThoughtSteps([]);
            skip = false;
            break;
          case ExecutionState.TASK_PAUSE:
            break;
          case ExecutionState.TASK_RESUME:
            break;
          case ExecutionState.TASK_METRICS:
            try {
              if (content) {
                const metrics = JSON.parse(content) as TaskMetrics;
                setMessages((prev) => applyMetricsToLastSystemMessage(prev, metrics));

                // Update session metadata with task metrics
                if (sessionIdRef.current) {
                  chatHistoryStore
                    .updateSessionMetrics(sessionIdRef.current, metrics)
                    .catch((err) => console.error("Failed to update session metrics:", err));

                  // Sync usage data to backend database
                  chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
                    const url = tabs[0]?.url;
                    usageSyncService
                      .queueTaskExecution(
                        sessionIdRef.current!,
                        "Task Execution",
                        "success",
                        metrics,
                        url,
                      )
                      .catch((err) => console.error("Failed to queue usage sync:", err));
                  });
                }
              }
            } catch (e) {
              console.error("Failed to parse metrics", e);
            }
            skip = true;
            break;
          default:
            console.error("Invalid task state", state);
            return;
        }
        break;
      case Actors.USER:
        break;
      case Actors.PLANNER:
        switch (state) {
          case ExecutionState.STEP_START:
            displayProgress = true;
            setChainOfThoughtSteps((prev) => addPlannerStep(prev, timestamp));
            break;
          case ExecutionState.STEP_THINKING:
            setChainOfThoughtSteps((prev) =>
              addPlannerStepThinking(prev, timestamp, content || ""),
            );
            skip = true;
            break;
          case ExecutionState.STEP_OK:
            setChainOfThoughtSteps((prev) =>
              updateLastPlannerStep(prev, {
                label: "Planning complete",
                description: content || undefined,
                status: "complete",
              }),
            );
            skip = false;
            break;
          case ExecutionState.STEP_FAIL:
            setChainOfThoughtSteps((prev) =>
              updateLastPlannerStep(prev, {
                label: "Planning failed",
                description: content || "",
                status: "complete",
              }),
            );
            skip = false;
            break;
          case ExecutionState.STEP_CANCEL:
            setChainOfThoughtSteps(removeActivePlannerSteps);
            break;
          default:
            console.error("Invalid step state", state);
            return;
        }
        break;
      case Actors.NAVIGATOR:
        switch (state) {
          case ExecutionState.STEP_START:
            displayProgress = true;
            setChainOfThoughtSteps((prev) =>
              addNavigatorStep(prev, timestamp, content || "Navigating..."),
            );
            break;
          case ExecutionState.STEP_OK:
            displayProgress = false;
            setChainOfThoughtSteps((prev) =>
              updateLastNavigatorStepOnly(prev, {
                label: "Navigation complete",
                status: "complete",
              }),
            );
            break;
          case ExecutionState.STEP_FAIL:
            skip = false;
            displayProgress = false;
            setChainOfThoughtSteps((prev) =>
              updateLastNavigatorStepOnly(prev, {
                label: "Navigation failed",
                description: content || "",
                status: "complete",
              }),
            );
            break;
          case ExecutionState.STEP_CANCEL:
            displayProgress = false;
            setChainOfThoughtSteps(removeActiveNavigatorSteps);
            break;
          case ExecutionState.ACT_START:
            if (content !== "cache_content") {
              skip = false;
              setChainOfThoughtSteps((prev) =>
                addNavigatorActionStep(prev, timestamp, content || "Performing action..."),
              );
            }
            break;
          case ExecutionState.ACT_OK:
            skip = !isReplayingRef.current;
            setChainOfThoughtSteps((prev) =>
              updateLastNavigatorActionStep(prev, {
                description: content || "",
                status: "complete",
              }),
            );
            break;
          case ExecutionState.ACT_FAIL:
            skip = false;
            setChainOfThoughtSteps((prev) => markLastNavigatorActionFailed(prev, content || ""));
            break;
          default:
            console.error("Invalid action", state);
            return;
        }
        break;
      default:
        console.error("Unknown actor", actor);
        return;
    }

    if (!skip) {
      appendMessage({
        actor,
        content: content || "",
        timestamp: timestamp,
      });
    }

    if (displayProgress) {
      appendMessage({
        actor,
        content: PROGRESS_MESSAGE,
        timestamp: timestamp,
      });
    }
  }

  // Handle replay command
  const handleReplay = async (historySessionId: string): Promise<void> => {
    try {
      // Check if replay is enabled in settings
      if (!replayEnabled) {
        appendMessage({
          actor: Actors.SYSTEM,
          content: t("chat_replay_disabled"),
          timestamp: Date.now(),
        });
        return;
      }

      // Check if history exists using loadAgentStepHistory
      const historyData = await chatHistoryStore.loadAgentStepHistory(historySessionId);
      if (!historyData) {
        appendMessage({
          actor: Actors.SYSTEM,
          content: t("chat_replay_noHistory", historySessionId.substring(0, 20)),
          timestamp: Date.now(),
        });
        return;
      }

      // Get the original session metadata to retrieve the URL
      const originalSession = await chatHistoryStore.getSession(historySessionId);
      const originalUrl = originalSession?.url;

      // Get current tab ID
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabId = tabs[0]?.id;
      if (!tabId) {
        throw new Error("No active tab found");
      }

      // Navigate to the original URL if it exists and is different from current URL
      if (originalUrl && originalUrl !== tabs[0]?.url) {
        try {
          await chrome.tabs.update(tabId, { url: originalUrl });
          // Wait a bit for navigation to complete
          await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
          console.warn("Failed to navigate to original URL:", error);
        }
      }

      // Clear messages if we're in a historical session
      if (isHistoricalSession) {
        setMessages([]);
      }

      // Create a new chat session for this replay task
      const newSession = await chatHistoryStore.createSession(
        `Replay of ${historySessionId.substring(0, 20)}...`,
        tabs[0]?.url,
      );

      // Store the new session ID in both state and ref
      const newTaskId = newSession.id;
      setCurrentSessionId(newTaskId);
      sessionIdRef.current = newTaskId;

      // Send replay command to background
      setInputEnabled(false);
      setShowStopButton(true);

      // Reset follow-up mode and historical session flags
      setIsFollowUpMode(false);
      setIsHistoricalSession(false);

      const userMessage = {
        actor: Actors.USER,
        content: `/replay ${historySessionId}`,
        timestamp: Date.now(),
      };

      // Add the user message to the new session
      appendMessage(userMessage, sessionIdRef.current);

      // Setup connection if not exists
      if (!isConnected()) {
        setupConnection();
      }

      // Send replay command to background with the task from history
      sendMessage({
        type: "replay",
        taskId: newTaskId,
        tabId: tabId,
        historySessionId: historySessionId,
        task: historyData.task,
      });

      appendMessage({
        actor: Actors.SYSTEM,
        content: t("chat_replay_starting", historyData.task),
        timestamp: Date.now(),
      });
      setIsReplaying(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      appendMessage({
        actor: Actors.SYSTEM,
        content: t("chat_replay_failed", errorMessage),
        timestamp: Date.now(),
      });
    }
  };

  // Handle custom commands in both modes
  const handleCustomCommand = async (command: string, selectedTabs?: TabReference[]) => {
    try {
      // Get the full command object to access mode
      const commandObj = await CustomCommandService.getCommandByCommandString(command);
      if (!commandObj) {
        return;
      }

      // Use first selected tab if provided, otherwise get current tab info for context
      const tabToUse =
        selectedTabs && selectedTabs.length > 0
          ? selectedTabs[0]
          : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

      // Get page content for the tab to use
      let pageContentToUse = pageSummary.pageContent;
      if (
        selectedTabs &&
        selectedTabs.length > 0 &&
        selectedTabs[0].id !==
          (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id
      ) {
        // If using a different tab, we need to fetch its content
        pageContentToUse = "";
      }

      // Execute custom command to get processed prompt
      // Use the command from the object to ensure correct format
      const customPrompt = await CustomCommandService.executeCommand(commandObj.command, {
        pageContent: pageContentToUse,
        pageTitle: tabToUse?.title,
        pageUrl: tabToUse?.url,
        userInput: command,
      });

      if (!customPrompt) {
        return;
      }

      // Determine the mode to use (default to "ask" for backward compatibility)
      const commandMode = commandObj.mode || "ask";

      // Add user message first
      const userMessage = {
        actor: Actors.USER,
        content: command,
        timestamp: Date.now(),
      };
      appendMessage(userMessage);

      // Execute based on mode
      if (commandMode === "ask") {
        await askMode.handleAskQuestion(customPrompt, selectedTabs);
      } else if (commandMode === "scraper") {
        // Switch to scraper mode and execute scraper logic
        setMode("scraper");

        // Get current tab
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];

        if (!currentTab?.id) {
          appendMessage({
            actor: Actors.SYSTEM,
            content: "No active tab found for scraping",
            timestamp: Date.now(),
          });
          return;
        }

        // Add scraper message
        appendMessage({
          actor: Actors.SYSTEM,
          content: customPrompt || "Starting scraper...",
          timestamp: Date.now(),
          type: "scraper",
          scraperData: {
            tabId: currentTab.id,
            intent: customPrompt,
          },
        });
      } else {
        // agent mode: switch to agent mode and send message
        setMode("agent");
        // Pass commandMode directly to avoid React state timing issue
        await handleSendMessage(customPrompt, commandMode as Mode, selectedTabs);
      }
    } catch (error) {
      console.error("Failed to handle custom command:", error);
      const errorMessage: Message = {
        actor: Actors.SYSTEM,
        content: "❌ Failed to execute custom command. Please try again.",
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      setInputEnabled(true);
      setShowStopButton(false);
    }
  };

  // Handle chat commands that start with /
  const handleCommand = async (
    command: string,
    selectedTabs?: TabReference[],
  ): Promise<boolean> => {
    try {
      // Check if it's a custom command
      const isCustomCommand = await CustomCommandService.isCustomCommand(command);
      if (isCustomCommand) {
        // Handle custom command based on current mode
        await handleCustomCommand(command, selectedTabs);
        return true;
      }

      // Setup connection if not exists
      if (!isConnected()) {
        setupConnection();
      }

      // Handle different system commands
      if (command === "@state") {
        sendMessage({
          type: "state",
        });
        return true;
      }

      if (command === "@nohighlight") {
        sendMessage({
          type: "nohighlight",
        });
        return true;
      }

      if (command.startsWith("@replay ")) {
        const parsed = parseReplayCommand(command);
        if (!parsed) {
          appendMessage({
            actor: Actors.SYSTEM,
            content: t("chat_replay_invalidArgs"),
            timestamp: Date.now(),
          });
          return true;
        }
        await handleReplay(parsed.historySessionId);
        return true;
      }

      if (command === "@notion") {
        await handleNotionSync();
        return true;
      }

      if (command === "@logseq") {
        await handleLogseqSync();
        return true;
      }

      // Unsupported command
      appendMessage({
        actor: Actors.SYSTEM,
        content: t("errors_cmd_unknown", command),
        timestamp: Date.now(),
      });
      return true;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error("Command error", errorMessage);
      appendMessage({
        actor: Actors.SYSTEM,
        content: errorMessage,
        timestamp: Date.now(),
      });
      return true;
    }
  };

  // Process @ commands and / commands. Returns true if the input was handled.
  const processCommand = async (
    trimmedText: string,
    selectedTabs?: TabReference[],
  ): Promise<boolean> => {
    const notionMatch = trimmedText.match(NOTION_CMD_REGEX);
    if (notionMatch) {
      await handleNotionSync(getOptionalNoteFromMatch(notionMatch));
      return true;
    }

    const logseqMatch = trimmedText.match(LOGSEQ_CMD_REGEX);
    if (logseqMatch) {
      await handleLogseqSync(getOptionalNoteFromMatch(logseqMatch));
      return true;
    }

    const scraperMatch = trimmedText.match(SCRAPER_CMD_REGEX);
    if (scraperMatch) {
      const intent = getOptionalNoteFromMatch(scraperMatch);

      // Get current tab
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];

      if (!activeTab?.id) {
        appendMessage({
          actor: Actors.SYSTEM,
          content: "No active tab found for scraping",
          timestamp: Date.now(),
        });
        return true;
      }

      // Add user message
      appendMessage({
        actor: Actors.USER,
        content: trimmedText,
        timestamp: Date.now(),
      });

      // Add scraper message (as chat message, not switching to scraper mode)
      appendMessage({
        actor: Actors.SYSTEM,
        content: intent || "Starting scraper...",
        timestamp: Date.now(),
        type: "scraper",
        scraperData: {
          tabId: activeTab.id,
          intent,
        },
      });
      return true;
    }

    // Check if the input is a command (starts with /)
    if (trimmedText.startsWith("/")) {
      const wasHandled = await handleCommand(trimmedText, selectedTabs);
      if (wasHandled) {
        return true;
      }
    }

    return false;
  };

  // Handle Ask mode message flow
  const sendAsk = async (trimmedText: string, selectedTabs?: TabReference[]): Promise<void> => {
    await askMode.handleAskQuestion(trimmedText, selectedTabs);
  };

  // Handle Agent/Task mode: session creation, connection setup, and message dispatch
  const sendAgent = async (text: string, selectedTabs?: TabReference[]): Promise<void> => {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabId = tabs[0]?.id;
      if (!tabId) {
        throw new Error("No active tab found");
      }

      setInputEnabled(false);
      setShowStopButton(true);

      // Create a new chat session for this task if not in follow-up mode and no current session
      if (!isFollowUpMode && !currentSessionId) {
        const tab = tabs[0];
        const newSession = await chatHistoryStore.createSession(
          text.substring(0, 50) + (text.length > 50 ? "..." : ""),
          tab?.url,
        );

        // Store the session ID in both state and ref
        const sessionId = newSession.id;
        setCurrentSessionId(sessionId);
        sessionIdRef.current = sessionId;
      }

      const userMessage = {
        actor: Actors.USER,
        content: text,
        timestamp: Date.now(),
      };

      // Add user message to chat
      appendMessage(userMessage, sessionIdRef.current);

      // Add context about selected tabs if any
      if (selectedTabs && selectedTabs.length > 0) {
        for (const tab of selectedTabs) {
          const tabContextMessage: Message = {
            actor: Actors.SYSTEM,
            content: `Selected tab: ${tab.title} (${tab.url})`,
            timestamp: Date.now(),
          };
          appendMessage(tabContextMessage, sessionIdRef.current);
        }
      }

      // Setup connection if not exists
      if (!isConnected()) {
        setupConnection();
      }

      // Send message using the utility function
      if (isFollowUpMode) {
        // Send as follow-up task
        await sendMessage({
          type: "follow_up_task",
          task: text,
          taskId: sessionIdRef.current,
          tabId,
          selectedTabId: selectedTabs && selectedTabs.length > 0 ? selectedTabs[0].id : undefined,
          selectedTabIds:
            selectedTabs && selectedTabs.length > 0 ? selectedTabs.map((t) => t.id) : undefined,
        });
      } else {
        // Send as new task
        await sendMessage({
          type: "new_task",
          task: text,
          taskId: sessionIdRef.current,
          tabId,
          selectedTabId: selectedTabs && selectedTabs.length > 0 ? selectedTabs[0].id : undefined,
          selectedTabIds:
            selectedTabs && selectedTabs.length > 0 ? selectedTabs.map((t) => t.id) : undefined,
        });
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error("Task error", errorMessage);
      appendMessage({
        actor: Actors.SYSTEM,
        content: errorMessage,
        timestamp: Date.now(),
      });
      setInputEnabled(true);
      setShowStopButton(false);
      stopConnection();
    }
  };

  const handleSendMessage = async (text: string, mode: Mode, selectedTabs?: TabReference[]) => {
    const trimmedText = text.trim();
    if (!trimmedText) {
      return;
    }

    // Check for @ commands and / commands
    if (await processCommand(trimmedText, selectedTabs)) {
      return;
    }

    // Handle Ask mode
    if (mode === "ask") {
      await sendAsk(trimmedText, selectedTabs);
      return;
    }

    // Handle Agent/Task mode
    await sendAgent(trimmedText, selectedTabs);
  };

  const handleStopTask = async () => {
    try {
      sendMessage({
        type: "cancel_task",
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error("cancel_task error", errorMessage);
      appendMessage({
        actor: Actors.SYSTEM,
        content: errorMessage,
        timestamp: Date.now(),
      });
      setInputEnabled(true);
      setShowStopButton(false);
    }
  };

  const handleNewChat = async () => {
    logger.info("handleNewChat");
    try {
      // Cancel any ongoing Ask mode requests
      if (mode === "ask") {
        askMode.cancelAskQuestion();
      }

      // If in scraper mode, switch back to agent mode
      if (mode === "scraper") {
        setMode("agent");
      }

      // Clear messages and start a new chat
      setMessages([]);
      setCurrentSessionId(null);
      sessionIdRef.current = null;
      setInputEnabled(true);
      setShowStopButton(false);
      setIsFollowUpMode(false);
      setIsHistoricalSession(false);

      // Reset summary-related states
      pageSummary.setSummaryGenerated(false);
      pageSummary.setPageContent("");
      // Only clear lastSummaryUrl to trigger useEffect for summary generation
      // Don't clear currentUrl to avoid double-triggering
      setLastSummaryUrl("");

      // Force trigger auto summary after state reset by manually checking and calling
      // This ensures auto summary is triggered even if useEffect doesn't fire immediately
      setTimeout(async () => {
        try {
          const settings = await generalSettingsStore.getSettings();
          if (settings.enableAutoSummary && !pageSummary.summaryGenerated && mode === "ask") {
            logger.info("generatePageSummary", settings.customSummaryPrompt);
            await pageSummary.generatePageSummary(settings.customSummaryPrompt);
          }
        } catch (error) {
          console.error("Failed to trigger auto summary after new chat:", error);
        }
      }, 100);

      // Disconnect any existing connection
      stopConnection();

      // Let the URL monitoring useEffect handle summary generation uniformly
      // This avoids duplicate generatePageSummary calls
    } catch (error) {
      console.error("Failed to start new chat:", error);
    }
  };

  const handleBookmarkSelect = async (bookmark: FavoritePrompt) => {
    // Switch to the bookmark's specified mode first
    setMode(bookmark.mode);

    // Check if this is the special Summary bookmark
    if (bookmark.action === "generate_summary") {
      try {
        const settings = await generalSettingsStore.getSettings();
        await pageSummary.generatePageSummary(settings.customSummaryPrompt);
      } catch (error) {
        console.error("Failed to generate summary from bookmark:", error);
      }
      return;
    }

    // Regular bookmark handling - set input text
    if (setInputTextRef.current) {
      setInputTextRef.current(bookmark.content);
    }
  };

  const handleCommandSelect = async (command: string) => {
    // Handle built-in commands with special logic
    if (command === "@notion") {
      await handleNotionSync();
      return;
    }

    if (command === "@scraper") {
      // Get current tab
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];

      if (!currentTab?.id) {
        appendMessage({
          actor: Actors.SYSTEM,
          content: "No active tab found for scraping",
          timestamp: Date.now(),
        });
        return;
      }

      // Add user message
      appendMessage({
        actor: Actors.USER,
        content: "@scraper",
        timestamp: Date.now(),
      });

      // Switch to scraper mode and add scraper message
      setMode("scraper");
      appendMessage({
        actor: Actors.SYSTEM,
        content: "Starting scraper...",
        timestamp: Date.now(),
        type: "scraper",
        scraperData: {
          tabId: currentTab.id,
          intent: undefined,
        },
      });
      return;
    }

    // Check if it's a custom command
    const isCustomCommand = await CustomCommandService.isCustomCommand(command);
    if (isCustomCommand) {
      // Directly execute the command based on its configured mode
      // Get command object (includes both user and built-in commands)
      const commandObj = await CustomCommandService.getCommandByCommandString(command);
      if (!commandObj) {
        return;
      }

      // Use current tab info for context
      const tabToUse = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

      // Get page content for the tab to use
      const pageContentToUse = pageSummary.pageContent;

      // Execute custom command to get processed prompt
      // Use the command from the object to ensure correct format
      const customPrompt = await CustomCommandService.executeCommand(commandObj.command, {
        pageContent: pageContentToUse,
        pageTitle: tabToUse?.title,
        pageUrl: tabToUse?.url,
        userInput: command,
      });

      if (!customPrompt) {
        return;
      }

      // Determine the mode to use (default to "ask" for backward compatibility)
      const commandMode = commandObj.mode || "ask";

      // Add user message first
      const userMessage = {
        actor: Actors.USER,
        content: command,
        timestamp: Date.now(),
      };
      appendMessage(userMessage);

      // Execute based on mode
      if (commandMode === "ask") {
        await askMode.handleAskQuestion(customPrompt);
      } else if (commandMode === "scraper") {
        // Switch to scraper mode and execute scraper logic
        setMode("scraper");

        // Get current tab
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];

        if (!currentTab?.id) {
          appendMessage({
            actor: Actors.SYSTEM,
            content: "No active tab found for scraping",
            timestamp: Date.now(),
          });
          return;
        }

        // Add scraper message
        appendMessage({
          actor: Actors.SYSTEM,
          content: customPrompt || "Starting scraper...",
          timestamp: Date.now(),
          type: "scraper",
          scraperData: {
            tabId: currentTab.id,
            intent: customPrompt,
          },
        });
      } else {
        // agent mode: switch to agent mode and send message
        setMode("agent");
        // Pass commandMode directly to avoid React state timing issue
        await handleSendMessage(customPrompt, commandMode as Mode);
      }
    } else {
      // For non-custom commands, fill the input field
      if (setInputTextRef.current) {
        setInputTextRef.current(command);
      }
    }
  };

  const handleAutoSummary = async () => {
    try {
      const settings = await generalSettingsStore.getSettings();
      await pageSummary.generatePageSummary(settings.customSummaryPrompt);
    } catch (error) {
      console.error("Failed to generate summary:", error);
    }
  };

  const handleCleanAllSessions = async () => {
    // Show confirmation dialog
    const confirmed = window.confirm(t("chat_history_cleanAll_confirm"));
    if (!confirmed) {
      return;
    }
    await sessions.handleCleanAllSessions(currentSessionId, () => {
      // Callback after cleaning
    });
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      stopConnection();
      // Cleanup audio recording
      if ("cleanup" in audioRecording) {
        (audioRecording as any).cleanup();
      }
    };
  }, [stopConnection]);

  // Optimized scroll behavior to prevent flickering during streaming
  useEffect(() => {
    // Skip scrolling during streaming to avoid constant smooth animations
    if (pageSummary.isGeneratingSummary || askMode.isGeneratingAnswer) {
      return;
    }
    // Scroll smoothly when new messages arrive (only when not streaming)
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pageSummary.isGeneratingSummary, askMode.isGeneratingAnswer]);

  return (
    <div className="relative">
      <div
        className={`flex h-screen flex-col ${isDarkMode ? "bg-slate-900" : "bg-sky-50 bg-cover bg-no-repeat"} overflow-hidden border ${isDarkMode ? "border-sky-800" : "border-[rgb(186,230,253)]"} rounded-2xl`}
      >
        <SidePanelHeader
          onToggleHistory={async () => {
            if (!isHistoryDrawerOpen) {
              await sessions.loadChatSessions();
            }
            setIsHistoryDrawerOpen(!isHistoryDrawerOpen);
          }}
          onNewChat={handleNewChat}
          onOpenFeedback={() => setShowFeedbackDialog(true)}
          showMcpIcon={showMcpIcon}
        />

        {/* Show loading state while checking model configuration */}
        {hasConfiguredModels === null && <LoadingState isDarkMode={isDarkMode} />}

        {/* Show feature introduction when no models are configured and user is not authenticated */}
        {hasConfiguredModels === false && !isAuthenticated && (
          <WelcomeView isDarkMode={isDarkMode} onLogin={login} />
        )}

        {/* Show normal chat interface when models are configured */}
        {hasConfiguredModels === true &&
          (mode === "scraper" ? (
            // Scraper mode UI
            <div
              className={`flex-1 overflow-x-hidden overflow-y-scroll scroll-smooth px-3 py-0 ${isDarkMode ? "bg-slate-900/80" : ""}`}
            >
              <ScraperMode currentTab={currentTab} isDarkMode={isDarkMode} />
            </div>
          ) : (
            // Agent/Ask mode UI
            <>
              {messages.length >= 0 && (
                <MessageArea
                  messages={messages}
                  messagesContainerRef={messagesContainerRef}
                  messagesEndRef={messagesEndRef}
                  currentSessionId={currentSessionId}
                  currentUrl={currentUrl}
                  onToast={addToast}
                  onGenerateShareImage={async (contentRef) => {
                    if (!contentRef?.current) {
                      addToast("Unable to generate image: content not found", "error");
                      return;
                    }
                    try {
                      const imageBase64 = await generateShareImage(contentRef.current);
                      const filename = `onpiste-share-${new Date().toISOString().split("T")[0]}.png`;
                      downloadScreenshot(imageBase64, filename);
                      addToast("Image downloaded successfully", "success");
                    } catch (error) {
                      console.error("Failed to generate image:", error);
                      addToast("Failed to generate image", "error");
                    }
                  }}
                  favoritePrompts={favorites.favoritePrompts}
                  onBookmarkSelect={handleBookmarkSelect}
                  onBookmarkUpdateTitle={favorites.handleBookmarkUpdateTitle}
                  onBookmarkDelete={favorites.handleBookmarkDelete}
                  onBookmarkReorder={favorites.handleBookmarkReorder}
                  isHistoricalSession={isHistoricalSession}
                  isGenerating={
                    mode === "ask"
                      ? askMode.isGeneratingAnswer || pageSummary.isGeneratingSummary
                      : showStopButton
                  }
                  chainOfThoughtSteps={chainOfThoughtSteps}
                />
              )}
              <div className="relative">
                <ChatControls
                  currentTab={currentTab}
                  onSendMessage={handleSendMessage}
                  onStopTask={handleStopTask}
                  onDownloadTranscript={handleDownloadTranscript}
                  onMicClick={audioRecording.handleMicClick}
                  isRecording={audioRecording.isRecording}
                  isProcessingSpeech={audioRecording.isProcessingSpeech}
                  disabled={!inputEnabled || isHistoricalSession}
                  showStopButton={showStopButton}
                  showDownloadTranscript={isYouTubeVideoUrl(currentTab?.url)}
                  isDownloadingTranscript={isDownloadingTranscript}
                  setInputContent={(setter) => {
                    setInputTextRef.current = setter;
                  }}
                  historicalSessionId={
                    isHistoricalSession && replayEnabled ? currentSessionId : null
                  }
                  onReplay={handleReplay}
                  mode={mode}
                  onModeChange={setMode}
                  isGeneratingAnswer={askMode.isGeneratingAnswer}
                  onMessageSent={() => {
                    // Scroll to bottom when message is sent via @ mention
                    setTimeout(() => {
                      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                    }, 50);
                  }}
                  onRemoveContext={() => setCurrentTab(undefined)}
                />
                {messages.length === 0 && (
                  <QuickStart
                    onCommandSelect={handleCommandSelect}
                    onAutoSummary={handleAutoSummary}
                    isDarkMode={isDarkMode}
                  />
                )}
              </div>
            </>
          ))}
      </div>

      {/* History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        sessions={sessions.chatSessions}
        onSessionSelect={sessions.handleSessionSelect}
        onSessionDelete={(sessionId) => sessions.handleSessionDelete(sessionId, currentSessionId)}
        onCleanAllSessions={handleCleanAllSessions}
        isDarkMode={isDarkMode}
      />

      {/* Feedback Dialog */}
      <FeedbackDialog
        isOpen={showFeedbackDialog}
        onClose={() => setShowFeedbackDialog(false)}
        sessionId={currentSessionId || ""}
        messages={messages}
        currentUrl={currentUrl}
        isDarkMode={isDarkMode}
        onToast={addToast}
      />

      {/* Toast Container */}
      <ToastContainer isDarkMode={isDarkMode} />
    </div>
  );
};

export default SidePanel;
