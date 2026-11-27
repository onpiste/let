import type { ChatMessage } from "@onpiste/storage";
import type { CreateJobOptions, ScheduledJob, UpdateJobOptions } from "../types";

/**
 * Message types for scheduler communication between background and UI
 */

// Base message structure
export interface SchedulerMessage {
  type: string;
  requestId?: string;
}

// Request message types
export interface CreateJobMessage extends SchedulerMessage {
  type: "SCHEDULER_CREATE_JOB";
  options: CreateJobOptions;
}

export interface UpdateJobMessage extends SchedulerMessage {
  type: "SCHEDULER_UPDATE_JOB";
  jobId: string;
  updates: UpdateJobOptions;
}

export interface DeleteJobMessage extends SchedulerMessage {
  type: "SCHEDULER_DELETE_JOB";
  jobId: string;
}

export interface GetJobMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_JOB";
  jobId: string;
}

export interface GetAllJobsMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_ALL_JOBS";
}

export interface TriggerJobMessage extends SchedulerMessage {
  type: "SCHEDULER_TRIGGER_JOB";
  jobId: string;
}

export interface ValidateCronMessage extends SchedulerMessage {
  type: "SCHEDULER_VALIDATE_CRON";
  expression: string;
}

export interface GetJobStatsMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_JOB_STATS";
  jobId: string;
}

export interface GetJobExecutionsMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_JOB_EXECUTIONS";
  jobId: string;
}

export interface GetSchedulerStatsMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_STATS";
}

export interface ConvertChatToJobMessage extends SchedulerMessage {
  type: "SCHEDULER_CONVERT_CHAT_TO_JOB";
  sessionId: string;
  messages: ChatMessage[];
  tabId?: number;
  selectedTabIds?: number[];
  jobName: string;
  cronExpression: string;
}

export interface GetCronPresetsMessage extends SchedulerMessage {
  type: "SCHEDULER_GET_CRON_PRESETS";
  category?: string;
}

// Response message types
export interface SchedulerResponse {
  type: string;
  requestId?: string;
  success: boolean;
  error?: string;
}

export interface CreateJobResponse extends SchedulerResponse {
  type: "SCHEDULER_CREATE_JOB_RESPONSE";
  job?: ScheduledJob;
}

export interface UpdateJobResponse extends SchedulerResponse {
  type: "SCHEDULER_UPDATE_JOB_RESPONSE";
  job?: ScheduledJob;
}

export interface DeleteJobResponse extends SchedulerResponse {
  type: "SCHEDULER_DELETE_JOB_RESPONSE";
}

export interface GetJobResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_JOB_RESPONSE";
  job?: ScheduledJob;
}

export interface GetAllJobsResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_ALL_JOBS_RESPONSE";
  jobs?: ScheduledJob[];
}

export interface TriggerJobResponse extends SchedulerResponse {
  type: "SCHEDULER_TRIGGER_JOB_RESPONSE";
}

export interface ValidateCronResponse extends SchedulerResponse {
  type: "SCHEDULER_VALIDATE_CRON_RESPONSE";
  isValid?: boolean;
  humanReadable?: string;
  nextRun?: number;
  warnings?: string[];
  suggestions?: string[];
}

export interface GetJobStatsResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_JOB_STATS_RESPONSE";
  stats?: any;
}

export interface GetJobExecutionsResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_JOB_EXECUTIONS_RESPONSE";
  executions?: any[];
}

export interface GetSchedulerStatsResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_STATS_RESPONSE";
  stats?: {
    totalJobs: number;
    activeJobs: number;
    totalExecutions: number;
    nextJobRun: { jobId: string; nextRun: number } | null;
  };
}

export interface ConvertChatToJobResponse extends SchedulerResponse {
  type: "SCHEDULER_CONVERT_CHAT_TO_JOB_RESPONSE";
  job?: ScheduledJob;
}

export interface GetCronPresetsResponse extends SchedulerResponse {
  type: "SCHEDULER_GET_CRON_PRESETS_RESPONSE";
  presets?: Array<{
    name: string;
    expression: string;
    description: string;
    category: string;
  }>;
}

// Event messages (from background to UI)
export interface SchedulerEventMessage {
  type: "SCHEDULER_EVENT";
  eventType: string;
  jobId: string;
  timestamp: number;
  data?: any;
}

// Union types for type safety
export type SchedulerRequestMessage =
  | CreateJobMessage
  | UpdateJobMessage
  | DeleteJobMessage
  | GetJobMessage
  | GetAllJobsMessage
  | TriggerJobMessage
  | ValidateCronMessage
  | GetJobStatsMessage
  | GetJobExecutionsMessage
  | GetSchedulerStatsMessage
  | ConvertChatToJobMessage
  | GetCronPresetsMessage;

export type SchedulerResponseMessage =
  | CreateJobResponse
  | UpdateJobResponse
  | DeleteJobResponse
  | GetJobResponse
  | GetAllJobsResponse
  | TriggerJobResponse
  | ValidateCronResponse
  | GetJobStatsResponse
  | GetJobExecutionsResponse
  | GetSchedulerStatsResponse
  | ConvertChatToJobResponse
  | GetCronPresetsResponse;

export type SchedulerAnyMessage =
  | SchedulerRequestMessage
  | SchedulerResponseMessage
  | SchedulerEventMessage;
