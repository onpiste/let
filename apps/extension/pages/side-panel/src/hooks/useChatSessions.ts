import {
  chatHistoryStore,
  type FavoritePrompt,
  favoritesStorage,
  type TaskMetrics,
} from "@onpiste/storage";
import { useCallback, useState } from "react";

interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  url?: string;
  taskMetrics?: TaskMetrics;
}

interface UseChatSessionsProps {
  onSessionChange: (sessionId: string | null, messages: any[], isHistorical: boolean) => void;
}

interface UseChatSessionsReturn {
  chatSessions: ChatSession[];
  loadChatSessions: () => Promise<void>;
  handleSessionSelect: (sessionId: string) => Promise<void>;
  handleSessionDelete: (sessionId: string, currentSessionId: string | null) => Promise<void>;
  handleSessionBookmark: (sessionId: string) => Promise<FavoritePrompt[]>;
  handleCleanAllSessions: (currentSessionId: string | null, onConfirm: () => void) => Promise<void>;
}

export const useChatSessions = ({
  onSessionChange,
}: UseChatSessionsProps): UseChatSessionsReturn => {
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);

  const loadChatSessions = useCallback(async () => {
    try {
      const sessions = await chatHistoryStore.getSessionsMetadata();
      setChatSessions(sessions.sort((a, b) => b.createdAt - a.createdAt));
    } catch (error) {
      console.error("Failed to load chat sessions:", error);
    }
  }, []);

  const handleSessionSelect = useCallback(
    async (sessionId: string) => {
      try {
        const fullSession = await chatHistoryStore.getSession(sessionId);

        if (fullSession && fullSession.messages.length > 0) {
          onSessionChange(fullSession.id, fullSession.messages, true);
        }
      } catch (error) {
        console.error("Failed to load session:", error);
      }
    },
    [onSessionChange],
  );

  const handleSessionDelete = useCallback(
    async (sessionId: string, currentSessionId: string | null) => {
      try {
        await chatHistoryStore.deleteSession(sessionId);
        await loadChatSessions();
        if (sessionId === currentSessionId) {
          onSessionChange(null, [], false);
        }
      } catch (error) {
        console.error("Failed to delete session:", error);
      }
    },
    [loadChatSessions, onSessionChange],
  );

  const handleSessionBookmark = useCallback(
    async (sessionId: string): Promise<FavoritePrompt[]> => {
      try {
        const fullSession = await chatHistoryStore.getSession(sessionId);

        if (fullSession && fullSession.messages.length > 0) {
          // Get the session title
          const sessionTitle = fullSession.title;
          // Get the first 8 words of the title
          const title = sessionTitle.split(" ").slice(0, 8).join(" ");

          // Get the first message content (the task)
          const taskContent = fullSession.messages[0]?.content || "";

          // Add to favorites storage
          await favoritesStorage.addPrompt(title, taskContent);

          // Return updated favorites
          return await favoritesStorage.getAllPrompts();
        }
      } catch (error) {
        console.error("Failed to pin session to favorites:", error);
      }
      return [];
    },
    [],
  );

  const handleCleanAllSessions = async (currentSessionId: string | null, onConfirm: () => void) => {
    try {
      // Clear all sessions from storage
      await chatHistoryStore.clearAllSessions();

      // Reload the sessions list
      await loadChatSessions();

      // Clear current session if it exists
      if (currentSessionId) {
        onSessionChange(null, [], false);
        onConfirm();
      }
    } catch (error) {
      console.error("Failed to clean all sessions:", error);
      throw error;
    }
  };

  return {
    chatSessions,
    loadChatSessions,
    handleSessionSelect,
    handleSessionDelete,
    handleSessionBookmark,
    handleCleanAllSessions,
  };
};
