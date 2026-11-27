import { t } from "@onpiste/i18n";
import type { ChatMessage, Message, TaskMetrics } from "@onpiste/storage";
import {
  LogseqService,
  logseqSettingsStore,
  NotionService,
  notionSettingsStore,
  submitMessageFeedback,
} from "@onpiste/storage";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from "@workspace/ui/components/ai-elements/chain-of-thought";
import { Activity, Copy, LucideIcon, MousePointer2, Share2, ThumbsDown } from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";
import { RiNotionFill, RiRoadMapLine } from "react-icons/ri";
import { ACTOR_PROFILES } from "../types/message";
import { copyToClipboard } from "../utils/clipboard";
import MarkdownRenderer from "./MarkdownRenderer";
import ScraperMessage from "./ScraperMessage";
import { ShareModal } from "./ShareModal";
import { formatMetricsTooltip } from "./TaskMetricsDisplay";

export type ChainStep = {
  id: string;
  actor: "navigator" | "planner";
  label: string;
  description?: string;
  status: "complete" | "active" | "pending";
  timestamp: number;
};

interface MessageListProps {
  messages: Message[];
  isDarkMode?: boolean;
  sessionId?: string;
  currentUrl?: string;
  onToast?: (message: string, type: "success" | "error" | "info") => void;
  onGenerateShareImage?: (contentRef: React.RefObject<HTMLDivElement | null>) => Promise<void>;
  isHistoricalSession?: boolean;
  isGenerating?: boolean;
  chainOfThoughtSteps?: ChainStep[];
  tabId?: number;
  selectedTabIds?: number[];
}

export default memo(function MessageList({
  messages,
  isDarkMode = false,
  sessionId,
  currentUrl,
  onToast,
  onGenerateShareImage,
  isHistoricalSession = false,
  isGenerating = false,
  chainOfThoughtSteps = [],
  tabId,
  selectedTabIds,
}: MessageListProps) {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Find the last system message (excluding metrics messages)
  // Use useMemo to avoid recalculating on every render
  const lastSystemMessageIndex = useMemo(
    () =>
      messages.length > 0
        ? (messages
            .map((m, i) => ({ actor: m.actor, type: m.type, index: i }))
            .filter(({ actor, type }) => actor === "system" && type !== "metrics")
            .pop()?.index ?? -1)
        : -1,
    [messages],
  );

  return (
    <>
      <div className="max-w-full space-y-2">
        {messages.length === 0 ? (
          <div className={`text-center py-8 ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
            No messages in this conversation.
          </div>
        ) : (
          messages.map((message, index) => {
            const isLastSystemMessage = index === lastSystemMessageIndex;

            // Skip standalone metrics messages (legacy format)
            if (message.type === "metrics" && message.actor === "system") {
              return null;
            }

            // Determine if this message is currently streaming (loading state)
            // Streaming when:
            // 1. Not viewing a historical session (already completed)
            // 2. AND currently generating (isGenerating flag from parent)
            // 3. AND is a system message (not user message)
            // 4. AND is the last system message (only show loading on the most recent one)
            // 5. AND either content is empty OR content exists but no metrics yet
            const isStreaming =
              !isHistoricalSession &&
              isGenerating &&
              message.actor === "system" &&
              message.content !== "Showing progress..." &&
              isLastSystemMessage &&
              (message.content === "" || !message.metrics);

            return (
              <MessageBlock
                key={`${message.actor}-${message.timestamp}`}
                message={message}
                isSameActor={index > 0 ? messages[index - 1].actor === message.actor : false}
                isDarkMode={isDarkMode}
                sessionId={sessionId}
                currentUrl={currentUrl}
                allMessages={messages}
                onToast={onToast}
                showShareButton={isLastSystemMessage}
                onShareClick={() => setIsShareModalOpen(true)}
                metrics={message.metrics} // Use metrics from message directly
                isStreaming={isStreaming}
              />
            );
          })
        )}

        {/* Special case: If all messages are metrics messages (filtered out), show a message */}
        {messages.length > 0 && messages.every((m) => m.type === "metrics") && (
          <div className={`text-center py-8 ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
            This conversation only contains metrics data. The actual messages may not have been
            saved properly.
          </div>
        )}

        {/* Chain of Thought - unified display for Navigator and Planner steps */}
        {chainOfThoughtSteps.length > 0 && (
          <div
            className={`my-2 flex max-w-full gap-3 mt-4 border-t ${isDarkMode ? "border-sky-800/50" : "border-sky-200/50"} pt-4`}
          >
            <div className="min-w-0 flex-1 mt-2">
              <ChainOfThought defaultOpen={true} className="max-w-fit w-full">
                <ChainOfThoughtHeader>
                  {chainOfThoughtSteps.some((s) => s.status === "active")
                    ? "Agent working..."
                    : "Agent steps"}
                </ChainOfThoughtHeader>
                <ChainOfThoughtContent>
                  {chainOfThoughtSteps.map((step) => {
                    const icon = step.actor === "planner" ? RiRoadMapLine : MousePointer2;
                    return (
                      <ChainOfThoughtStep
                        key={step.id}
                        icon={icon as LucideIcon}
                        label={step.label}
                        description={step.description}
                        status={step.status}
                      />
                    );
                  })}
                </ChainOfThoughtContent>
              </ChainOfThought>
            </div>
          </div>
        )}
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        messages={messages}
        onToast={onToast}
        isDarkMode={isDarkMode}
        onGenerateImage={onGenerateShareImage}
      />
    </>
  );
});

interface MessageBlockProps {
  message: Message;
  isSameActor: boolean;
  isDarkMode?: boolean;
  sessionId?: string;
  currentUrl?: string;
  allMessages: Message[];
  onToast?: (message: string, type: "success" | "error" | "info") => void;
  showShareButton?: boolean;
  onShareClick?: () => void;
  metrics?: TaskMetrics;
  isStreaming?: boolean;
}

const COPY_COOLDOWN_MS = 1000; // 1 second
const FEEDBACK_COOLDOWN_MS = 2000; // 2 seconds

function MessageBlock({
  message,
  isSameActor,
  isDarkMode = false,
  sessionId,
  currentUrl,
  allMessages,
  onToast,
  showShareButton = false,
  onShareClick,
  metrics,
  isStreaming = false,
}: MessageBlockProps) {
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<"idle" | "success" | "error">("idle");
  const [lastClickTime, setLastClickTime] = useState(0);
  const [notionEnabled, setNotionEnabled] = useState(false);
  const [logseqEnabled, setLogseqEnabled] = useState(false);
  const [notionSyncStatus, setNotionSyncStatus] = useState<
    "idle" | "syncing" | "success" | "error"
  >("idle");
  const [logseqSyncStatus, setLogseqSyncStatus] = useState<
    "idle" | "syncing" | "success" | "error"
  >("idle");

  // Check if integrations are configured on mount
  useEffect(() => {
    Promise.all([notionSettingsStore.isConfigured(), logseqSettingsStore.isConfigured()]).then(
      ([notionConfigured, logseqConfigured]) => {
        setNotionEnabled(notionConfigured);
        setLogseqEnabled(logseqConfigured);
      },
    );
  }, []);

  if (!message.actor) {
    console.error("No actor found");
    return <div />;
  }
  const actor = ACTOR_PROFILES[message.actor as keyof typeof ACTOR_PROFILES];
  const isProgress = message.content === "Showing progress...";
  const isSystemMessage = message.actor === "system";

  // Don't render progress messages since they're now shown in Chain of Thought
  if (isProgress) {
    return null;
  }

  const handleCopy = async () => {
    const now = Date.now();
    if (now - lastClickTime < COPY_COOLDOWN_MS) {
      return; // Prevent rapid clicking
    }
    setLastClickTime(now);

    const success = await copyToClipboard(message.content);
    if (success) {
      onToast?.(t("feedback_copy_success"), "success");
    } else {
      onToast?.(t("feedback_copy_fail"), "error");
    }
  };

  const handleThumbsDown = async () => {
    const now = Date.now();
    if (now - lastClickTime < FEEDBACK_COOLDOWN_MS) {
      return; // Prevent rapid clicking
    }
    setLastClickTime(now);

    if (!sessionId || !currentUrl) {
      console.error("Missing sessionId or currentUrl for feedback");
      return;
    }

    setIsSubmittingFeedback(true);
    setFeedbackStatus("idle");

    try {
      const result = await submitMessageFeedback(message, sessionId, allMessages, currentUrl);

      if (result.success) {
        setFeedbackStatus("success");
        onToast?.(t("feedback_thumbsDown_success"), "success");
      } else {
        setFeedbackStatus("error");
        onToast?.(t("feedback_thumbsDown_fail"), "error");
      }
    } catch (error) {
      console.error("Failed to submit feedback:", error);
      setFeedbackStatus("error");
      onToast?.(t("feedback_thumbsDown_fail"), "error");
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const handleNotionSync = async () => {
    if (notionSyncStatus === "syncing") {
      return; // Prevent multiple clicks
    }

    setNotionSyncStatus("syncing");

    try {
      const isConfigured = await notionSettingsStore.isConfigured();
      if (!isConfigured) {
        onToast?.(t("notion_sync_notConfigured"), "error");
        setNotionSyncStatus("error");
        setTimeout(() => setNotionSyncStatus("idle"), 3000);
        return;
      }

      // Get current tab title
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];

      // Convert Message to ChatMessage if needed
      const chatMessage: ChatMessage = {
        ...message,
        id: crypto.randomUUID(),
      };

      const result = await NotionService.syncMessage(
        chatMessage,
        currentUrl,
        sessionId,
        currentTab?.title,
      );

      if (result.success) {
        setNotionSyncStatus("success");
        onToast?.(t("notion_sync_success"), "success");
        setTimeout(() => setNotionSyncStatus("idle"), 3000);
      } else {
        setNotionSyncStatus("error");
        onToast?.(t("notion_sync_error", [result.error || "Unknown error"]), "error");
        setTimeout(() => setNotionSyncStatus("idle"), 3000);
      }
    } catch (error: any) {
      console.error("Failed to sync to Notion:", error);
      setNotionSyncStatus("error");
      onToast?.(t("notion_sync_error", [error?.message || "Unknown error"]), "error");
      setTimeout(() => setNotionSyncStatus("idle"), 3000);
    }
  };

  const handleLogseqSync = async () => {
    if (logseqSyncStatus === "syncing") {
      return;
    }

    setLogseqSyncStatus("syncing");

    try {
      const isConfigured = await logseqSettingsStore.isConfigured();
      if (!isConfigured) {
        onToast?.(t("logseq_sync_notConfigured"), "error");
        setLogseqSyncStatus("error");
        setTimeout(() => setLogseqSyncStatus("idle"), 3000);
        return;
      }

      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];

      const chatMessage: ChatMessage = {
        ...message,
        id: crypto.randomUUID(),
      };

      const result = await LogseqService.syncMultipleMessages(
        [chatMessage],
        currentUrl,
        sessionId,
        currentTab?.title,
      );

      if (result.success) {
        setLogseqSyncStatus("success");
        onToast?.(t("logseq_command_success", ["1"]), "success");
        setTimeout(() => setLogseqSyncStatus("idle"), 3000);
      } else {
        setLogseqSyncStatus("error");
        onToast?.(t("logseq_command_error", [result.error || "Unknown error"]), "error");
        setTimeout(() => setLogseqSyncStatus("idle"), 3000);
      }
    } catch (error: any) {
      console.error("Failed to sync to Logseq:", error);
      setLogseqSyncStatus("error");
      onToast?.(t("logseq_command_error", [error?.message || "Unknown error"]), "error");
      setTimeout(() => setLogseqSyncStatus("idle"), 3000);
    }
  };

  return (
    <div
      className={`my-2 flex max-w-full gap-3 ${
        !isSameActor
          ? `mt-4 border-t ${isDarkMode ? "border-sky-800/50" : "border-sky-200/50"} pt-4 first:mt-0 first:border-t-0 first:pt-0`
          : ""
      }`}
    >
      <div className="min-w-0 flex-1 mt-2">
        {!isSameActor && (
          <div
            className={`mb-1 text-sm font-semibold ${isDarkMode ? "text-gray-200" : "text-gray-900"}`}
          >
            {actor.name}
          </div>
        )}

        <div className="space-y-0.5 relative group">
          {/* Render scraper message type */}
          {message.type === "scraper" && message.scraperData ? (
            <ScraperMessage
              tabId={message.scraperData.tabId}
              intent={message.scraperData.intent}
              isDarkMode={isDarkMode}
            />
          ) : (
            <>
              <div
                className={`break-words text-sm ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {message.content === "" && isSystemMessage && isStreaming ? (
                  // Show loading indicator when message content is empty (before first chunk)
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
                    <span className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                      Loading...
                    </span>
                  </div>
                ) : (
                  <MarkdownRenderer
                    content={message.content}
                    isDarkMode={isDarkMode}
                    className="prose prose-sm max-w-none"
                  />
                )}
              </div>

              {/* Feedback Actions - Only show for SYSTEM messages */}
              {isSystemMessage && (
                <div className="flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  {/* Token usage button - show loading icon when streaming, or metrics when available */}
                  {isStreaming ? (
                    <button
                      type="button"
                      className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors"
                      title="Generating..."
                    >
                      <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
                    </button>
                  ) : (
                    metrics &&
                    metrics.totalTokens > 0 && (
                      <button
                        type="button"
                        className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors"
                        title={formatMetricsTooltip(metrics)}
                      >
                        <Activity className="w-4 h-4" />
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors`}
                    title={t("feedback_copy_title")}
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleThumbsDown}
                    disabled={isSubmittingFeedback}
                    className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors ${
                      isSubmittingFeedback ? "cursor-not-allowed opacity-50" : ""
                    } ${
                      feedbackStatus === "success"
                        ? "text-green-500"
                        : feedbackStatus === "error"
                          ? "text-red-500"
                          : ""
                    }`}
                    title={
                      isSubmittingFeedback
                        ? "Submitting feedback..."
                        : t("feedback_thumbsDown_title")
                    }
                  >
                    {isSubmittingFeedback ? (
                      <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
                    ) : (
                      <ThumbsDown className="w-4 h-4" />
                    )}
                  </button>

                  {/* Share button - only show on last system message */}
                  {showShareButton && onShareClick && (
                    <button
                      type="button"
                      onClick={onShareClick}
                      className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors`}
                      title="Share conversation"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}

                  {/* Notion sync button - only show when Notion is enabled */}
                  {notionEnabled && (
                    <button
                      type="button"
                      onClick={handleNotionSync}
                      disabled={notionSyncStatus === "syncing"}
                      className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors ${
                        notionSyncStatus === "syncing" ? "cursor-not-allowed opacity-50" : ""
                      } ${
                        notionSyncStatus === "success"
                          ? "text-green-500"
                          : notionSyncStatus === "error"
                            ? "text-red-500"
                            : ""
                      }`}
                      title={
                        notionSyncStatus === "syncing"
                          ? "Syncing to Notion..."
                          : t("notion_sync_button")
                      }
                    >
                      {notionSyncStatus === "syncing" ? (
                        <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
                      ) : (
                        <RiNotionFill className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  {/* Logseq sync button - only show when Logseq is enabled */}
                  {logseqEnabled && (
                    <button
                      type="button"
                      onClick={handleLogseqSync}
                      disabled={logseqSyncStatus === "syncing"}
                      className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-400 transition-colors ${
                        logseqSyncStatus === "syncing" ? "cursor-not-allowed opacity-50" : ""
                      } ${
                        logseqSyncStatus === "success"
                          ? "text-green-500"
                          : logseqSyncStatus === "error"
                            ? "text-red-500"
                            : ""
                      }`}
                      title={
                        logseqSyncStatus === "syncing" ? "Syncing to Logseq..." : "Sync to Logseq"
                      }
                    >
                      {logseqSyncStatus === "syncing" ? (
                        <div className="w-4 h-4 animate-spin border-2 border-gray-400 border-t-transparent rounded-full" />
                      ) : (
                        <LogseqIcon className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          <div
            className={`text-right absolute right-2 bottom-[4px] text-xs opacity-0 group-hover:opacity-100 transition-opacity duration-200 ${isDarkMode ? "text-gray-500" : "text-gray-300"}`}
          >
            {formatTimestamp(message.timestamp)}
          </div>
        </div>
      </div>
    </div>
  );
}

function LogseqIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      xmlSpace="preserve"
      viewBox="0 0 512 512"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M116.6 0h278.8C459.8 0 512 59.7 512 133.4v245.2c0 73.7-52.2 133.4-116.6 133.4H116.6C52.2 512 0 452.3 0 378.6V133.4C0 59.7 52.2 0 116.6 0"
        fill="#002b34"
      />
      <g transform="translate(249.21 50.169)" fill="#86c8c8">
        <path d="M-82.1 132.1c-24 27.4-68.3 27.9-98.9 1.1s-36.1-70.7-12.2-98.2 68.1-28.2 98.9-1.5c30.7 26.7 36.3 70.6 12.5 98.2" />
        <ellipse cx="55" cy="278.5" rx="166.7" ry="130.2" />
        <ellipse cx="40.1" cy="49.8" rx="70.6" ry="45.5" transform="rotate(-12.081 40.04 49.823)" />
      </g>
    </svg>
  );
}

/**
 * Formats a timestamp (in milliseconds) to a readable time string
 * @param timestamp Unix timestamp in milliseconds
 * @returns Formatted time string
 */
function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();

  // Check if the message is from today
  const isToday = date.toDateString() === now.toDateString();

  // Check if the message is from yesterday
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  // Check if the message is from this year
  const isThisYear = date.getFullYear() === now.getFullYear();

  // Format the time (HH:MM)
  const timeStr = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (isToday) {
    return timeStr; // Just show the time for today's messages
  }

  if (isYesterday) {
    return `Yesterday, ${timeStr}`;
  }

  if (isThisYear) {
    // Show month and day for this year
    return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
  }

  // Show full date for older messages
  return `${date.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" })}, ${timeStr}`;
}
