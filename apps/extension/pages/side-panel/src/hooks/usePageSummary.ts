import { createLogger } from "@onpiste/logger";
import {
  Actors,
  chatHistoryStore,
  generalSettingsStore,
  getDefaultSummaryPrompt,
  type Message,
  summaryService,
  type TaskMetrics,
  usageSyncService,
} from "@onpiste/storage";
import { useCallback, useRef, useState } from "react";
import { longContentService } from "../services/longContentService";
import type { PageContentPayload } from "../types/pageContent";

// Time window for deduplication: 5 minutes in milliseconds
const DEDUPLICATION_TIME_WINDOW_MS = 30 * 60 * 1000; // 300,000 ms

const logger = createLogger("PageSummary");

interface UsePageSummaryProps {
  currentSessionId: string | null;
  onMessage: (message: Message, sessionId?: string | null) => void;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  setupConnection: () => void;
  requestPageContent: (tabId: number) => Promise<PageContentPayload>;
  onError?: () => void; // Callback when summary generation fails
}

interface UsePageSummaryReturn {
  isGeneratingSummary: boolean;
  summaryGenerated: boolean;
  pageContent: string;
  generatePageSummary: (customPrompt?: string) => Promise<void>;
  cancelSummary: () => void;
  setSummaryGenerated: (generated: boolean) => void;
  setPageContent: (content: string) => void;
}

export const usePageSummary = ({
  currentSessionId,
  setMessages,
  setupConnection,
  requestPageContent,
  onError,
}: UsePageSummaryProps): UsePageSummaryReturn => {
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryGenerated, setSummaryGenerated] = useState(false);
  const [pageContent, setPageContent] = useState<string>("");
  const sessionIdRef = useRef<string | null>(currentSessionId);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeSummaryTimestampRef = useRef<number | null>(null);
  // Use a ref for synchronous check to prevent concurrent calls
  const isGeneratingRef = useRef<boolean>(false);

  // Update ref when currentSessionId changes
  sessionIdRef.current = currentSessionId;

  const removeActiveSummaryMessage = useCallback(() => {
    if (activeSummaryTimestampRef.current === null) {
      return;
    }

    const activeTimestamp = activeSummaryTimestampRef.current;
    setMessages((prev) =>
      prev.filter((msg) => !(msg.timestamp === activeTimestamp && msg.actor === Actors.SYSTEM)),
    );
    activeSummaryTimestampRef.current = null;
  }, [setMessages]);

  // Cancel ongoing summary generation
  const cancelSummary = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    removeActiveSummaryMessage();
    setIsGeneratingSummary(false);
    isGeneratingRef.current = false;
  }, [removeActiveSummaryMessage]);

  // Generate page summary using either LLM or Nano AI with streaming
  const generatePageSummary = async (customPrompt?: string) => {
    // Synchronous check using ref to prevent concurrent calls
    if (isGeneratingRef.current) {
      logger.info("Skipped generatePageSummary because another run is already active");
      return;
    }

    // Set ref immediately to prevent concurrent calls
    isGeneratingRef.current = true;
    const startTime = Date.now();
    const logStep = (step: string, extra?: Record<string, unknown>) => {
      logger.info("Auto summary step", {
        step,
        elapsedMs: Date.now() - startTime,
        ...extra,
      });
    };

    try {
      logStep("start", { hasCustomPrompt: Boolean(customPrompt) });
      // Check if we should use LLM-based summary instead of nano
      const shouldUseLLM = await summaryService.shouldUseLLM();
      logStep("resolved-summary-mode", { shouldUseLLM });
      const isLLMAvailable = await summaryService.isLLMAvailable();
      logStep("checked-llm-availability", { isLLMAvailable });

      // Check configuration errors
      const configSettings = await generalSettingsStore.getSettings();
      logStep("loaded-general-settings", {
        enableBuiltInAI: configSettings.enableBuiltInAI,
        enableAutoSummary: configSettings.enableAutoSummary,
      });
      if (!configSettings.enableBuiltInAI && !isLLMAvailable) {
        console.warn("Built-in AI disabled but no LLM summary model configured");
        logStep("aborted-missing-summary-provider");
        const errorMessage: Message = {
          actor: Actors.SYSTEM,
          content:
            '❌ Built-in AI is disabled but no Summary model is configured. Please either:\n• Enable "Built-in AI" in settings to use Nano, or\n• Configure a Summary model in Model Settings',
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMessage]);
        return;
      }

      if (shouldUseLLM && !isLLMAvailable) {
        console.warn("LLM summary requested but not configured");
        logStep("aborted-llm-not-configured");
        const errorMessage: Message = {
          actor: Actors.SYSTEM,
          content: "❌ Please configure a Summary model in settings to use LLM-based summaries.",
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMessage]);
        return;
      }

      // Cancel any ongoing summary generation
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        logStep("aborted-previous-run");
      }

      // Clean up any existing summary message from a previous generation
      removeActiveSummaryMessage();

      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      setIsGeneratingSummary(true);
      logStep("set-generating-state");

      // Get current tab ID
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabId = tabs[0]?.id;
      if (!tabId) {
        throw new Error("No active tab found");
      }
      logStep("resolved-active-tab", { tabId, url: tabs[0]?.url });

      // Setup connection if not exists
      setupConnection();
      logStep("setup-connection-called");

      // Request page content from background script using the main connection
      // IMPORTANT: This uses the main port connection, not a temporary port,
      // to avoid overriding currentPort and losing agent events
      const pageData = await requestPageContent(tabId);
      setPageContent(pageData.content);
      logStep("received-page-content", {
        url: pageData.url,
        title: pageData.title,
        contentLength: pageData.content.length,
        sourceType: pageData.sourceType,
      });

      if (!pageData.content || pageData.content.trim().length < 100) {
        console.warn("No meaningful content found on this page");
        logStep("aborted-no-meaningful-content", {
          trimmedContentLength: pageData.content.trim().length,
        });
        const noContentMessage: Message = {
          actor: Actors.SYSTEM,
          content: "No meaningful content found on this page.",
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, noContentMessage]);
        setSummaryGenerated(true);
        return;
      }

      // Create initial summary message
      const summaryMessage: Message = {
        actor: Actors.SYSTEM,
        content: "",
        timestamp: Date.now(),
      };
      const summaryMessageTimestamp = summaryMessage.timestamp;
      activeSummaryTimestampRef.current = summaryMessageTimestamp;
      setMessages((prev) => [...prev, summaryMessage]);
      logStep("created-summary-placeholder", { summaryMessageTimestamp });
      // Note: Don't set summaryGenerated=true here, only set it after successful completion
      // This allows retry if generation fails

      // Create or get current session for summary storage
      let summarySessionId = sessionIdRef.current;
      if (!summarySessionId) {
        // Check for duplicate recent session with same URL and only system messages
        const existingSession = await chatHistoryStore.findIdenticalRecentSession(
          pageData.url,
          DEDUPLICATION_TIME_WINDOW_MS,
        );
        logStep("checked-duplicate-session", {
          foundDuplicate: Boolean(existingSession),
        });

        if (existingSession) {
          summarySessionId = existingSession.sessionId;
          sessionIdRef.current = summarySessionId;

          // Clear old messages from the duplicate session
          await chatHistoryStore.replaceSessionMessages(summarySessionId);
          logStep("cleared-duplicate-session-messages", { summarySessionId });

          // Update session title to reflect the current visit
          await chatHistoryStore.updateTitle(summarySessionId, `${pageData.title || "Untitled"}`);
          logStep("updated-duplicate-session-title", { summarySessionId });
        } else {
          // No duplicate found, create new session
          const newSession = await chatHistoryStore.createSession(
            `${pageData.title || "Untitled"}`,
            pageData.url,
          );
          summarySessionId = newSession.id;
          sessionIdRef.current = summarySessionId;
          logStep("created-summary-session", { summarySessionId });
        }
      } else {
        logStep("reused-current-session", { summarySessionId });
      }

      // Build combined prompt with domain-specific instructions
      const settings = await generalSettingsStore.getSettings();
      logStep("reloaded-general-settings-for-prompt");
      const domainPrompt = await generalSettingsStore.getDomainPrompt(pageData.url);
      logStep("loaded-domain-prompt", { hasDomainPrompt: Boolean(domainPrompt) });

      // Base prompt priority: explicit customPrompt > settings.customSummaryPrompt > default
      const basePrompt = customPrompt || settings.customSummaryPrompt || getDefaultSummaryPrompt();

      // Append domain-specific prompt if available
      let finalPrompt = basePrompt;
      if (domainPrompt) {
        finalPrompt = `${basePrompt}\n\nDomain-specific instructions:\n${domainPrompt}`;
      }
      logStep("prepared-final-prompt", {
        promptLength: finalPrompt.length,
      });

      // Generate summary with streaming (either LLM or nano)
      let fullSummary = "";
      let tokenUsage: { promptTokens: number; completionTokens: number } | undefined;
      const summaryStartTime = Date.now();
      let firstChunkLogged = false;
      logStep("stream-start", { useLLM: shouldUseLLM });
      const summaryPromise = new Promise<void>((resolve, reject) => {
        (async () => {
          try {
            for await (const response of longContentService.generateSummaryStreaming({
              pageData,
              customPrompt: finalPrompt,
              useLLM: shouldUseLLM,
              signal,
              onProgress: (content) => {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.timestamp === summaryMessageTimestamp && msg.actor === Actors.SYSTEM
                      ? { ...msg, content }
                      : msg,
                  ),
                );
              },
            })) {
              if (signal.aborted) {
                reject(new Error("Request cancelled"));
                return;
              }

              if (!firstChunkLogged) {
                firstChunkLogged = true;
                logStep("stream-first-chunk", {
                  streamElapsedMs: Date.now() - summaryStartTime,
                  contentLength: response.content.length,
                });
              }

              fullSummary = response.content;
              if (response.tokenUsage) {
                tokenUsage = response.tokenUsage;
              }
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.timestamp === summaryMessageTimestamp && msg.actor === Actors.SYSTEM
                    ? { ...msg, content: response.content }
                    : msg,
                ),
              );
            }
            logStep("stream-complete", {
              streamElapsedMs: Date.now() - summaryStartTime,
              finalContentLength: fullSummary.length,
              hasTokenUsage: Boolean(tokenUsage),
            });
            resolve();
          } catch (error) {
            reject(error);
          }
        })();
      });

      await summaryPromise;

      // Create and attach metrics if token usage is available
      if (tokenUsage) {
        const executionTimeMs = Date.now() - summaryStartTime;
        const metrics: TaskMetrics = {
          executionTimeMs,
          totalTokens: tokenUsage.promptTokens + tokenUsage.completionTokens,
          promptTokens: tokenUsage.promptTokens,
          completionTokens: tokenUsage.completionTokens,
        };

        // Attach metrics to the summary message using timestamp
        setMessages((prev) =>
          prev.map((msg) =>
            msg.timestamp === summaryMessageTimestamp && msg.actor === Actors.SYSTEM
              ? { ...msg, metrics }
              : msg,
          ),
        );

        // Save the complete summary with metrics to chat history
        if (summarySessionId) {
          const finalSummaryMessage: Message = {
            actor: Actors.SYSTEM,
            content: fullSummary,
            timestamp: Date.now(),
            metrics,
          };
          chatHistoryStore
            .addMessage(summarySessionId, finalSummaryMessage)
            .catch((err) => console.error("Failed to save summary to history:", err));
        }

        // Also update session metadata with task metrics
        if (summarySessionId) {
          chatHistoryStore
            .updateSessionMetrics(summarySessionId, metrics)
            .catch((err) => console.error("Failed to update session metrics:", err));
        }

        // Sync usage data to backend database
        if (summarySessionId) {
          const currentTab = await chrome.tabs.query({ active: true, currentWindow: true });
          const url = currentTab[0]?.url;
          usageSyncService
            .queueTaskExecution(summarySessionId, "Page Summary", "success", metrics, url)
            .catch((err) => console.error("Failed to queue usage sync:", err));
        }
        logStep("saved-summary-with-metrics", {
          summarySessionId,
          executionTimeMs,
          totalTokens: metrics.totalTokens,
        });
      } else if (summarySessionId) {
        // No metrics, just save the summary
        const finalSummaryMessage: Message = {
          actor: Actors.SYSTEM,
          content: fullSummary,
          timestamp: Date.now(),
        };
        chatHistoryStore
          .addMessage(summarySessionId, finalSummaryMessage)
          .catch((err) => console.error("Failed to save summary to history:", err));
        logStep("saved-summary-without-metrics", {
          summarySessionId,
          finalContentLength: fullSummary.length,
        });
      }

      // Mark summary as successfully generated
      setSummaryGenerated(true);
      logStep("completed-successfully", {
        summarySessionId,
        totalElapsedMs: Date.now() - startTime,
      });
    } catch (error) {
      // Don't show error message if request was cancelled
      if (error instanceof Error && error.message === "Request cancelled") {
        removeActiveSummaryMessage();
        // Reset summaryGenerated to allow retry
        setSummaryGenerated(false);
        logStep("cancelled", { totalElapsedMs: Date.now() - startTime });
        return;
      }

      console.error("Failed to generate summary:", error);
      logger.error("Auto summary failed", {
        elapsedMs: Date.now() - startTime,
        error,
      });

      // Determine error message based on what was being used
      const shouldUseLLM = await summaryService.shouldUseLLM();
      const errorMsg = error instanceof Error ? error.message : String(error);

      let errorContent: string;
      if (shouldUseLLM) {
        // Using LLM (gateway or configured model)
        if (errorMsg.includes("not configured") || errorMsg.includes("not found")) {
          errorContent =
            "❌ Failed to generate page summary. Please check your model configuration or try enabling Built-in AI in settings.";
        } else {
          errorContent = `❌ Failed to generate page summary: ${errorMsg}`;
        }
      } else {
        // Using Chrome Nano AI - show specific error message
        errorContent = `❌ Failed to generate page summary: ${errorMsg}`;
      }

      if (activeSummaryTimestampRef.current !== null) {
        const activeTimestamp = activeSummaryTimestampRef.current;
        setMessages((prev) => {
          let replaced = false;
          const nextMessages = prev.map((msg) => {
            if (msg.timestamp === activeTimestamp && msg.actor === Actors.SYSTEM) {
              replaced = true;
              return { ...msg, content: errorContent };
            }
            return msg;
          });

          if (replaced) {
            return nextMessages;
          }

          return [
            ...nextMessages,
            {
              actor: Actors.SYSTEM,
              content: errorContent,
              timestamp: Date.now(),
            },
          ];
        });
      } else {
        const errorMessage: Message = {
          actor: Actors.SYSTEM,
          content: errorContent,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      }

      // Reset summaryGenerated to false on error to allow retry
      setSummaryGenerated(false);

      // Notify parent component about the error so it can clear lastSummaryUrl
      if (onError) {
        onError();
      }
    } finally {
      setIsGeneratingSummary(false);
      isGeneratingRef.current = false;
      abortControllerRef.current = null;
      logStep("cleanup-finished", {
        summaryGenerated: summaryGenerated || false,
      });
    }
  };

  return {
    isGeneratingSummary,
    summaryGenerated,
    pageContent,
    generatePageSummary,
    cancelSummary,
    setSummaryGenerated,
    setPageContent,
  };
};
