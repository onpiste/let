import {
  Actors,
  chatHistoryStore,
  generalSettingsStore,
  type Message,
  summaryService,
  type TaskMetrics,
  usageSyncService,
} from "@onpiste/storage";
import { CustomCommandService } from "@onpiste/storage/lib/services/customCommandService";
import { useRef, useState } from "react";
import { longContentService } from "../services/longContentService";
import type { PageContentPayload } from "../types/pageContent";
import type { TabReference } from "../types/tab";

interface UseAskModeProps {
  currentSessionId: string | null;
  isFollowUpMode: boolean;
  pageContent: string;
  onMessage: (message: Message, sessionId?: string | null) => void;
  onSessionCreated: (sessionId: string) => void;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  setPageContent: (content: string) => void;
  setupConnection: () => void;
  requestPageContent: (tabId: number) => Promise<PageContentPayload>;
}

interface UseAskModeReturn {
  isGeneratingAnswer: boolean;
  handleAskQuestion: (question: string, selectedTabs?: TabReference[]) => Promise<void>;
  cancelAskQuestion: () => void;
}

/**
 * Get page content from a specific tab
 * @param tabId - The tab ID to get content from
 * @param tabTitle - The tab title (for error messages)
 * @param setupConnection - Function to setup connection
 * @param requestPageContent - Function to request page content through main connection
 * @returns Formatted page content string with title and URL
 */
async function getTabPageContent(
  tabId: number,
  tabTitle: string,
  setupConnection: () => void,
  requestPageContent: (tabId: number) => Promise<PageContentPayload>,
): Promise<string> {
  try {
    // Setup connection if not exists
    setupConnection();

    // Request page content from background script using the main connection
    // IMPORTANT: This uses the main port connection, not a temporary port,
    // to avoid overriding currentPort and losing agent events
    const pageData = await requestPageContent(tabId);

    // Check if content is meaningful
    if (!pageData.content || pageData.content.trim().length < 50) {
      console.warn(`No meaningful content found on tab ${tabId}: ${tabTitle}`);
      return `# ${pageData.title || tabTitle}\nURL: ${pageData.url}\n\n[Page content could not be extracted or is too short]\n\n---\n\n`;
    }

    return `# ${pageData.title}\nURL: ${pageData.url}\n\n${pageData.content}\n\n---\n\n`;
  } catch (error) {
    console.error(`Failed to get content from tab ${tabId}:`, error);
    return `# ${tabTitle}\nURL: \n\n[Failed to load content: ${error instanceof Error ? error.message : "Unknown error"}]\n\n---\n\n`;
  }
}

export const useAskMode = ({
  currentSessionId,
  isFollowUpMode,
  pageContent,
  onSessionCreated,
  setMessages,
  setPageContent,
  setupConnection,
  requestPageContent,
}: UseAskModeProps): UseAskModeReturn => {
  const [isGeneratingAnswer, setIsGeneratingAnswer] = useState(false);
  const sessionIdRef = useRef<string | null>(currentSessionId);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Update ref when currentSessionId changes
  sessionIdRef.current = currentSessionId;

  // Cancel ongoing ask question request
  const cancelAskQuestion = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGeneratingAnswer(false);
  };

  // Handle Ask mode questions with streaming
  const handleAskQuestion = async (question: string, selectedTabs?: TabReference[]) => {
    try {
      // Create a new AbortController for this request
      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      setIsGeneratingAnswer(true);

      // Check if we should use LLM for Ask mode too
      const shouldUseLLM = await summaryService.shouldUseLLM();
      const settings = await generalSettingsStore.getSettings();

      // Check configuration errors for Ask mode
      if (!settings.enableBuiltInAI && !(await summaryService.isLLMAvailable())) {
        const errorMessage: Message = {
          actor: Actors.SYSTEM,
          content:
            "❌ Built-in AI is disabled but no models configured for Ask mode. Please either enable Built-in AI or configure LLM models in settings.",
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, errorMessage]);

        // Save error message to chat history if we have a session
        if (sessionIdRef.current) {
          chatHistoryStore
            .addMessage(sessionIdRef.current, errorMessage)
            .catch((err) => console.error("Failed to save error message to history:", err));
        }
        return;
      }

      // Check if the question is a custom command
      const isCustomCommand = await CustomCommandService.isCustomCommand(question);
      let processedQuestion = question;

      if (isCustomCommand) {
        // Get current tab info for context
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0];

        // Execute custom command to get processed prompt
        const customPrompt = await CustomCommandService.executeCommand(question, {
          pageContent: pageContent,
          pageTitle: tab?.title,
          pageUrl: tab?.url,
          userInput: question,
        });

        if (customPrompt) {
          processedQuestion = customPrompt;
        }
      }

      // Get current tab info for URL context
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];

      // Create a new chat session for ask mode if not in follow-up mode and no current session
      if (!isFollowUpMode && !currentSessionId) {
        const newSession = await chatHistoryStore.createSession(
          question.substring(0, 50) + (question.length > 50 ? "..." : ""),
          tab?.url,
        );

        // Store the session ID in both state and ref
        const sessionId = newSession.id;
        sessionIdRef.current = sessionId;

        // Notify parent component about the new session
        onSessionCreated(sessionId);
      }

      // Add user question to messages
      const userMessage: Message = {
        actor: Actors.USER,
        content: question,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMessage]);

      // Save user message to chat history
      if (sessionIdRef.current) {
        chatHistoryStore
          .addMessage(sessionIdRef.current, userMessage)
          .catch((err) => console.error("Failed to save user message to history:", err));
      }

      // Get page content from all selected tabs or current tab
      let pageDataForAsk: PageContentPayload;

      if (selectedTabs && selectedTabs.length > 0) {
        // Get content from all selected tabs in parallel
        const tabContentPromises = selectedTabs.map((tab) =>
          getTabPageContent(tab.id, tab.title || "Unknown", setupConnection, requestPageContent),
        );

        // Wait for all tab content to be fetched
        const tabContents = await Promise.all(tabContentPromises);
        pageDataForAsk = {
          content: tabContents.join(""),
          title: "Selected Tabs",
          url: tab?.url || "",
          sourceType: "webpage",
        };
      } else {
        // Use current tab content if no tabs selected
        let currentPageContent = pageContent;
        if (!currentPageContent) {
          const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
          const tabId = tabs[0]?.id;
          if (!tabId) {
            throw new Error("No active tab found");
          }

          pageDataForAsk = await requestPageContent(tabId);
          currentPageContent = pageDataForAsk.content;
          setPageContent(currentPageContent);
        } else {
          pageDataForAsk = {
            content: currentPageContent,
            title: tab?.title || "Untitled Page",
            url: tab?.url || "",
            sourceType: tab?.url?.includes("youtube.com") ? "youtube-transcript" : "webpage",
          };
        }
      }

      // Create initial AI answer message with loading indicator
      const aiMessage: Message = {
        actor: Actors.SYSTEM,
        content: "🤔 thinking...",
        timestamp: Date.now(),
      };
      const aiMessageTimestamp = aiMessage.timestamp;
      setMessages((prev) => [...prev, aiMessage]);

      let fullAnswer: string;
      let tokenUsage: { promptTokens: number; completionTokens: number } | undefined;
      const askStartTime = Date.now();

      const answerPromise = new Promise<string>((resolve, reject) => {
        const timeout = shouldUseLLM
          ? null
          : setTimeout(() => {
              reject(new Error("Timeout waiting for nano AI answer"));
            }, 60000);

        signal.addEventListener("abort", () => {
          if (timeout) {
            clearTimeout(timeout);
          }
          reject(new Error("Request cancelled"));
        });

        (async () => {
          try {
            let accumulatedAnswer = "";
            for await (const response of longContentService.generateAskStreaming({
              question: processedQuestion,
              pageData: pageDataForAsk,
              useLLM: shouldUseLLM,
              signal,
              onProgress: (content) => {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.timestamp === aiMessageTimestamp && msg.actor === Actors.SYSTEM
                      ? { ...msg, content }
                      : msg,
                  ),
                );
              },
            })) {
              if (signal.aborted) {
                if (timeout) {
                  clearTimeout(timeout);
                }
                reject(new Error("Request cancelled"));
                return;
              }
              accumulatedAnswer = response.content;
              if (response.tokenUsage) {
                tokenUsage = response.tokenUsage;
              }
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.timestamp === aiMessageTimestamp && msg.actor === Actors.SYSTEM
                    ? { ...msg, content: response.content }
                    : msg,
                ),
              );
            }
            if (timeout) {
              clearTimeout(timeout);
            }
            resolve(accumulatedAnswer);
          } catch (error) {
            if (timeout) {
              clearTimeout(timeout);
            }
            reject(error);
          }
        })();
      });

      fullAnswer = await answerPromise;

      // Update the message with the complete answer using timestamp
      setMessages((prev) =>
        prev.map((msg) =>
          msg.timestamp === aiMessageTimestamp &&
          msg.actor === Actors.SYSTEM &&
          msg.content === "🤔 thinking..."
            ? { ...msg, content: fullAnswer }
            : msg,
        ),
      );

      // Create and attach metrics if token usage is available (only for LLM)
      if (shouldUseLLM && tokenUsage) {
        const executionTimeMs = Date.now() - askStartTime;
        const metrics: TaskMetrics = {
          executionTimeMs,
          totalTokens: tokenUsage.promptTokens + tokenUsage.completionTokens,
          promptTokens: tokenUsage.promptTokens,
          completionTokens: tokenUsage.completionTokens,
        };

        // Attach metrics to the AI message using timestamp
        setMessages((prev) =>
          prev.map((msg) =>
            msg.timestamp === aiMessageTimestamp && msg.actor === Actors.SYSTEM
              ? { ...msg, metrics }
              : msg,
          ),
        );

        // Save AI response with metrics to chat history
        if (sessionIdRef.current) {
          const aiMessage: Message = {
            actor: Actors.SYSTEM,
            content: fullAnswer,
            timestamp: Date.now(),
            metrics,
          };
          chatHistoryStore
            .addMessage(sessionIdRef.current, aiMessage)
            .catch((err) => console.error("Failed to save AI response to history:", err));

          // Also update session metadata with task metrics
          chatHistoryStore
            .updateSessionMetrics(sessionIdRef.current, metrics)
            .catch((err) => console.error("Failed to update session metrics:", err));

          // Sync usage data to backend database
          const currentTab = await chrome.tabs.query({ active: true, currentWindow: true });
          const url = currentTab[0]?.url;
          usageSyncService
            .queueTaskExecution(sessionIdRef.current, "Ask Question", "success", metrics, url)
            .catch((err) => console.error("Failed to queue usage sync:", err));
        }
      } else {
        // No metrics, just save the AI response
        if (sessionIdRef.current) {
          const aiMessage: Message = {
            actor: Actors.SYSTEM,
            content: fullAnswer,
            timestamp: Date.now(),
          };
          chatHistoryStore
            .addMessage(sessionIdRef.current, aiMessage)
            .catch((err) => console.error("Failed to save AI response to history:", err));
        }
      }
    } catch (error) {
      // Don't show error message if request was cancelled
      if (error instanceof Error && error.message === "Request cancelled") {
        return;
      }

      console.error("Failed to answer question:", error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorMessage: Message = {
        actor: Actors.SYSTEM,
        content: `❌ Failed to answer question: ${errorMsg}`,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMessage]);

      // Save error message to chat history
      if (sessionIdRef.current) {
        chatHistoryStore
          .addMessage(sessionIdRef.current, errorMessage)
          .catch((err) => console.error("Failed to save error message to history:", err));
      }
    } finally {
      setIsGeneratingAnswer(false);
      abortControllerRef.current = null;
    }
  };

  return {
    isGeneratingAnswer,
    handleAskQuestion,
    cancelAskQuestion,
  };
};
