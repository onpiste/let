import { t } from "@onpiste/i18n";
import { Actors, type Message } from "@onpiste/storage";
import { useCallback, useRef } from "react";

/**
 * Configuration for an integration service
 */
interface IntegrationConfig<TResult = any> {
  /** Name of the integration (e.g., "notion", "logseq") */
  name: string;
  /** Check if the integration is configured */
  isConfigured: () => Promise<boolean>;
  /** Sync messages to the integration service */
  syncMessages: (
    messages: Array<Message & { id: string }>,
    url?: string,
    sessionId?: string,
    title?: string,
    customNote?: string,
  ) => Promise<TResult>;
  /** Format the success message based on sync result */
  formatSuccessMessage: (result: TResult, messageCount: number) => string;
  /** i18n key for "not configured" message (must be a valid MessageKey) */
  i18nNotConfigured: string;
  /** i18n key for "syncing" message (must be a valid MessageKey) */
  i18nSyncing: string;
  /**
   * Returns true if this SYSTEM message is integration UI feedback (syncing, success, error)
   * and should be excluded when syncing to any integration. Used so we don't sync e.g.
   * "Successfully synced 3 messages to Notion" into Logseq.
   */
  isIntegrationStatusMessage: (content: string) => boolean;
}

interface UseIntegrationSyncProps {
  messages: Message[];
  sessionId: string | null;
  appendMessage: (message: Message) => void;
}

interface UseIntegrationSyncReturn {
  handleSync: (customNote?: string) => Promise<void>;
}

/**
 * Generic hook for syncing chat messages to external integration services
 *
 * This hook abstracts the common pattern of:
 * 1. Checking if service is configured
 * 2. Adding user and status messages
 * 3. Getting current tab context
 * 4. Converting messages to the required format
 * 5. Calling the sync service
 * 6. Showing success/error results
 *
 * @example
 * ```typescript
 * const { handleSync: handleNotionSync } = useIntegrationSync({
 *   messages,
 *   sessionId,
 *   appendMessage,
 * }, notionConfig);
 * ```
 */
export function useIntegrationSync<TResult = any>(
  { messages, sessionId, appendMessage }: UseIntegrationSyncProps,
  config: IntegrationConfig<TResult>,
): UseIntegrationSyncReturn {
  // Use refs to capture latest values and avoid stale closures
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  const handleSync = useCallback(
    async (customNote?: string) => {
      try {
        // Check if integration is configured
        const isConfigured = await config.isConfigured();
        if (!isConfigured) {
          appendMessage({
            actor: Actors.SYSTEM,
            content: t(config.i18nNotConfigured as any),
            timestamp: Date.now(),
          });
          return;
        }

        // Add user message showing the command
        const commandText = customNote ? `@${config.name} ${customNote}` : `@${config.name}`;
        appendMessage({
          actor: Actors.USER,
          content: commandText,
          timestamp: Date.now(),
        });

        // Show syncing status message
        appendMessage({
          actor: Actors.SYSTEM,
          content: t(config.i18nSyncing as any),
          timestamp: Date.now(),
        });

        // Get current tab context
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];

        // Exclude only integration UI feedback (Syncing..., Success, Not configured, Error).
        // Keep all other messages including SYSTEM (agent/assistant replies are SYSTEM).
        const conversationMessages = messagesRef.current.filter((msg) => {
          if (msg.actor !== Actors.SYSTEM) {
            return true;
          }
          return !config.isIntegrationStatusMessage(msg.content);
        });
        const chatMessages = conversationMessages.map((msg) => ({
          ...msg,
          id: crypto.randomUUID(),
        }));

        // Sync messages to the integration service
        const result = await config.syncMessages(
          chatMessages,
          currentTab?.url,
          sessionIdRef.current || undefined,
          currentTab?.title,
          customNote,
        );

        // Format and show success message
        const successMessage = config.formatSuccessMessage(result, chatMessages.length);
        appendMessage({
          actor: Actors.SYSTEM,
          content: successMessage,
          timestamp: Date.now(),
        });
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`Failed to sync to ${config.name}:`, error);

        appendMessage({
          actor: Actors.SYSTEM,
          content: t("integration_sync_error" as any, [config.name, errorMessage]),
          timestamp: Date.now(),
        });
      }
    },
    [appendMessage, config],
  );

  return { handleSync };
}
