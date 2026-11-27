/**
 * Shared types for usage tracking and synchronization
 */

export interface TaskExecutionData {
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

export interface UsageSyncRequest {
  taskExecutions: TaskExecutionData[];
  userAgent?: string;
}
