/**
 * Usage tracking types
 * These types should match the definitions in @cot/extension-shared/lib/utils/usage.ts
 */

export type TaskUseCase =
  | "summary"
  | "planner"
  | "navigator"
  | "scraper"
  | "ask";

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

export interface UsageSyncRequest {
  taskExecutions: TaskExecutionData[];
  userAgent?: string;
}
