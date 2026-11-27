import type { ChatMessage } from "@onpiste/storage";

export interface ScheduledJob {
  id: string;
  name: string;
  description?: string;
  cronExpression: string;
  task: string;
  tabId?: number;
  selectedTabIds?: number[];
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
  lastRunAt?: number;
  nextRunAt?: number;
  runCount: number;
  maxRuns?: number;
  sourceType: "chat" | "manual";
  chatSessionId?: string;
  originalMessages?: ChatMessage[];
}

export interface JobExecution {
  id: string;
  jobId: string;
  startedAt: number;
  finishedAt?: number;
  success?: boolean;
  error?: string;
  result?: any;
  executionContext?: {
    tabId?: number;
    url?: string;
    userAgent?: string;
  };
}

export interface CronComponents {
  minute: string;
  hour: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
}

export interface CronParseResult {
  isValid: boolean;
  components?: CronComponents;
  error?: string;
  nextRun?: number;
  humanReadable?: string;
}

export enum SchedulerEventType {
  JOB_SCHEDULED = "job_scheduled",
  JOB_STARTED = "job_started",
  JOB_COMPLETED = "job_completed",
  JOB_FAILED = "job_failed",
  JOB_CANCELLED = "job_cancelled",
  JOB_CREATED = "job_created",
  JOB_UPDATED = "job_updated",
  JOB_DELETED = "job_deleted",
  SCHEDULER_STARTED = "scheduler_started",
  SCHEDULER_STOPPED = "scheduler_stopped",
}

export interface SchedulerEvent {
  type: SchedulerEventType;
  jobId: string;
  timestamp: number;
  data?: any;
}

export interface CreateJobOptions {
  name: string;
  description?: string;
  task: string;
  cronExpression: string;
  tabId?: number;
  selectedTabIds?: number[];
  maxRuns?: number;
  sourceType?: "chat" | "manual";
  chatSessionId?: string;
  originalMessages?: ChatMessage[];
}

export interface UpdateJobOptions {
  name?: string;
  description?: string;
  task?: string;
  cronExpression?: string;
  isActive?: boolean;
  maxRuns?: number;
}

export interface JobListOptions {
  activeOnly?: boolean;
  limit?: number;
  offset?: number;
  sortBy?: "createdAt" | "nextRunAt" | "name";
  sortOrder?: "asc" | "desc";
}

export interface ExecutionListOptions {
  jobId?: string;
  limit?: number;
  offset?: number;
  sortBy?: "startedAt" | "finishedAt";
  sortOrder?: "asc" | "desc";
  successOnly?: boolean;
}
