import { t } from "@onpiste/i18n";
import { type Message, NotionService, notionSettingsStore } from "@onpiste/storage";
import { useIntegrationSync } from "./useIntegrationSync";

interface UseNotionSyncProps {
  messages: Message[];
  sessionId: string | null;
  appendMessage: (message: Message) => void;
}

interface UseNotionSyncReturn {
  handleNotionSync: (customNote?: string) => Promise<void>;
}

/**
 * Hook for syncing chat messages to Notion
 *
 * Provides a function to sync current conversation to a Notion database.
 * Handles configuration validation, message formatting, and result feedback.
 *
 * @param props - Messages, session ID, and message append function
 * @returns Object with handleNotionSync function
 *
 * @example
 * ```typescript
 * const { handleNotionSync } = useNotionSync({ messages, sessionId, appendMessage });
 * await handleNotionSync("Custom note for this conversation");
 * ```
 */
export const useNotionSync = ({
  messages,
  sessionId,
  appendMessage,
}: UseNotionSyncProps): UseNotionSyncReturn => {
  const { handleSync } = useIntegrationSync(
    { messages, sessionId, appendMessage },
    {
      name: "notion",
      isConfigured: () => notionSettingsStore.isConfigured(),
      syncMessages: async (chatMessages, url, sid) => {
        return await NotionService.syncMultipleMessages(chatMessages, url, sid);
      },
      formatSuccessMessage: (result, messageCount) => {
        // Notion returns { success: number, failed: number, errors: string[] }
        if (result.success > 0 && result.failed === 0) {
          return t("notion_command_success", [result.success.toString()]);
        }
        if (result.success > 0 && result.failed > 0) {
          return t("notion_command_partial", [result.success.toString(), result.failed.toString()]);
        }
        const errorMsg = result.errors?.length > 0 ? result.errors[0] : "Unknown error";
        return t("notion_command_error", [errorMsg]);
      },
      i18nNotConfigured: "notion_sync_notConfigured",
      i18nSyncing: "notion_command_syncing",
      isIntegrationStatusMessage: (content) => {
        if (content === t("notion_command_syncing")) {
          return true;
        }
        if (content === t("notion_sync_notConfigured")) {
          return true;
        }
        if (/Successfully synced \d+ message\(s\) to Notion/.test(content)) {
          return true;
        }
        if (/Synced \d+ message\(s\), \d+ failed/.test(content)) {
          return true;
        }
        const errorPrefix = t("notion_command_error", [""]).replace("Unknown error", "").trimEnd();
        if (errorPrefix && content.startsWith(errorPrefix)) {
          return true;
        }
        const syncErrorPrefix = t("integration_sync_error", ["notion", ""])
          .replace("Unknown error", "")
          .trimEnd();
        if (syncErrorPrefix && content.startsWith(syncErrorPrefix)) {
          return true;
        }
        return false;
      },
    },
  );

  return { handleNotionSync: handleSync };
};
