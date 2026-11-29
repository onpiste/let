import { extensionAuthStore } from "../auth/extensionAuth";
import { chatHistoryStore } from "../chat/history";
import type { TaskMetrics } from "../chat/types";
import { API_URL, CLOUD_SYNC_ENABLED } from "../constants";

// Types for usage synchronization
// These types should match the definitions in @cot/extension-shared/lib/utils/usage.ts
// and web/src/types/usage.ts to ensure consistency across packages
interface TaskExecutionData {
  taskId: string;
  taskTitle: string;
  status: "success" | "failed" | "cancelled";
  executionTimeMs: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  url?: string;
  timestamp: number;
}

interface UsageSyncRequest {
  taskExecutions: TaskExecutionData[];
  userAgent?: string;
}

interface SyncResponse {
  success: boolean;
  processedCount: number;
  totalTokensSynced: number;
  message: string;
}

class UsageSyncService {
  private syncQueue: TaskExecutionData[] = [];
  private isSyncing = false;
  private syncInterval: NodeJS.Timeout | null = null;
  private readonly MAX_QUEUE_SIZE = 50;
  private readonly MAX_RETRY_ATTEMPTS = 3;

  constructor() {
    this.startPeriodicSync();
  }

  /**
   * Start periodic sync every 1 minutes
   */
  private startPeriodicSync(): void {
    // Sync every 5 minutes
    this.syncInterval = setInterval(() => {
      this.syncPendingUsage().catch(() => {
        // Ignore errors in periodic sync
      });
    }, 5 * 1000);
  }

  /**
   * Stop periodic sync
   */
  public stopPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Queue task execution for sync
   */
  public async queueTaskExecution(
    taskId: string,
    taskTitle: string,
    status: "success" | "failed" | "cancelled",
    metrics?: TaskMetrics,
    url?: string
  ): Promise<void> {
    try {
      const taskExecution: TaskExecutionData = {
        taskId,
        taskTitle,
        status,
        executionTimeMs: metrics?.executionTimeMs || 0,
        totalTokens: metrics?.totalTokens || 0,
        promptTokens: metrics?.promptTokens || 0,
        completionTokens: metrics?.completionTokens || 0,
        url,
        timestamp: Date.now()
      };

      this.syncQueue.push(taskExecution);

      // If queue is getting large, trigger immediate sync
      if (this.syncQueue.length >= this.MAX_QUEUE_SIZE) {
        await this.syncPendingUsage();
      }
    } catch {
      // Error queueing task execution
    }
  }

  /**
   * Sync pending usage data to web backend
   */
  public async syncPendingUsage(): Promise<boolean> {
    if (!CLOUD_SYNC_ENABLED) {
      this.syncQueue = [];
      return false;
    }
    if (this.isSyncing || this.syncQueue.length === 0) {
      return false;
    }

    try {
      this.isSyncing = true;

      // Get auth token
      const authData = await extensionAuthStore.get();
      if (!authData?.token || Date.now() > authData.tokenExpiry) {
        return false;
      }

      // Prepare sync data
      const syncData: UsageSyncRequest = {
        taskExecutions: [...this.syncQueue],
        userAgent: navigator.userAgent
      };
      // Send to backend
      const success = await this.sendSyncRequest(syncData, authData.token);

      if (success) {
        // Clear synced items from queue
        this.syncQueue.splice(0, syncData.taskExecutions.length);
      }

      return success;
    } catch {
      return false;
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Send sync request to backend with retry logic
   */
  private async sendSyncRequest(
    syncData: UsageSyncRequest,
    token: string,
    attempt = 1
  ): Promise<boolean> {
    try {
      const response = await fetch(`${API_URL}/api/extension/sync-usage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(syncData)
      });

      if (!response.ok) {
        if (response.status === 401) {
          return false;
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result: SyncResponse = await response.json();
      return result.success;
    } catch {
      // Retry logic
      if (attempt < this.MAX_RETRY_ATTEMPTS) {
        const delay = 2 ** attempt * 1000; // Exponential backoff

        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.sendSyncRequest(syncData, token, attempt + 1);
      }

      return false;
    }
  }

  /**
   * Sync all chat session metrics to web backend
   */
  public async syncAllChatMetrics(): Promise<void> {
    if (!CLOUD_SYNC_ENABLED) return;
    try {
      const sessions = await chatHistoryStore.getSessionsMetadata();

      for (const session of sessions) {
        try {
          const fullSession = await chatHistoryStore.getSession(session.id);
          if (!fullSession?.taskMetrics) {
            continue;
          }

          // Determine status based on session completion
          const status = fullSession.messages.some(
            (m) => m.actor === "system" && m.content.includes("failed")
          )
            ? ("failed" as const)
            : ("success" as const);

          await this.queueTaskExecution(
            session.id,
            session.title,
            status,
            session.taskMetrics,
            session.url
          );
        } catch {
          // Error processing session
        }
      }
      await this.syncPendingUsage();
    } catch {
      // Error in syncAllChatMetrics
    }
  }

  /**
   * Get current sync queue status
   */
  public getSyncStatus(): {
    queueLength: number;
    isSyncing: boolean;
    lastSyncAttempt: number | null;
  } {
    return {
      queueLength: this.syncQueue.length,
      isSyncing: this.isSyncing,
      lastSyncAttempt: null // Could be enhanced to track this
    };
  }
}

// Create singleton instance
export const usageSyncService = new UsageSyncService();

// Export class for testing
export { UsageSyncService };
