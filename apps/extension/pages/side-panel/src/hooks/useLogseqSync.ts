import { t } from "@onpiste/i18n";
import { LogseqService, logseqSettingsStore, type Message } from "@onpiste/storage";
import { useIntegrationSync } from "./useIntegrationSync";

interface UseLogseqSyncProps {
  messages: Message[];
  sessionId: string | null;
  appendMessage: (message: Message) => void;
}

interface UseLogseqSyncReturn {
  handleLogseqSync: (customNote?: string) => Promise<void>;
}

/**
 * Hook for syncing chat messages to Logseq via local HTTP API
 *
 * Provides a function to sync current conversation to Logseq pages.
 * Handles configuration validation, message formatting, and result feedback.
 *
 * @param props - Messages, session ID, and message append function
 * @returns Object with handleLogseqSync function
 *
 * @example
 * ```typescript
 * const { handleLogseqSync } = useLogseqSync({ messages, sessionId, appendMessage });
 * await handleLogseqSync("Custom note for this conversation");
 * ```
 */
export const useLogseqSync = ({
  messages,
  sessionId,
  appendMessage,
}: UseLogseqSyncProps): UseLogseqSyncReturn => {
  const { handleSync } = useIntegrationSync(
    { messages, sessionId, appendMessage },
    {
      name: "logseq",
      isConfigured: () => logseqSettingsStore.isConfigured(),
      syncMessages: async (chatMessages, url, sid, title, customNote) => {
        return await LogseqService.syncMultipleMessages(chatMessages, url, sid, title, customNote);
      },
      formatSuccessMessage: (result, messageCount) => {
        // Logseq returns { success: boolean, error?: string }
        if (result.success) {
          return t("logseq_command_success", [messageCount.toString()]);
        }
        return t("logseq_command_error", [result.error || "Unknown error"]);
      },
      i18nNotConfigured: "logseq_sync_notConfigured",
      i18nSyncing: "logseq_command_syncing",
      isIntegrationStatusMessage: (content) => {
        if (content === t("logseq_command_syncing")) {
          return true;
        }
        if (content === t("logseq_sync_notConfigured")) {
          return true;
        }
        if (/Successfully synced \d+ message\(s\) to Logseq/.test(content)) {
          return true;
        }
        const errorPrefix = t("logseq_command_error", [""]).replace("Unknown error", "").trimEnd();
        if (errorPrefix && content.startsWith(errorPrefix)) {
          return true;
        }
        const syncErrorPrefix = t("integration_sync_error", ["logseq", ""])
          .replace("Unknown error", "")
          .trimEnd();
        if (syncErrorPrefix && content.startsWith(syncErrorPrefix)) {
          return true;
        }
        return false;
      },
    },
  );

  return { handleLogseqSync: handleSync };
};
