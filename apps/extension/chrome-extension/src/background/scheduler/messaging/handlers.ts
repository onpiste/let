import { createLogger } from "@onpiste/logger";
import { CronValidator } from "../cron";
import { getJobExecutor, getSchedulerService, isSchedulerInitialized } from "../index";
import { SchedulerSanitizer } from "../security/sanitizer";
import type {
  ConvertChatToJobMessage,
  CreateJobMessage,
  DeleteJobMessage,
  GetAllJobsMessage,
  GetCronPresetsMessage,
  GetJobExecutionsMessage,
  GetJobMessage,
  GetJobStatsMessage,
  GetSchedulerStatsMessage,
  SchedulerRequestMessage,
  SchedulerResponseMessage,
  TriggerJobMessage,
  UpdateJobMessage,
  ValidateCronMessage,
} from "./types";

/**
 * Message handlers for scheduler communication
 */

const logger = createLogger("scheduler-messaging");

export class SchedulerMessageHandlers {
  /**
   * Handle scheduler messages from UI components
   */
  static async handleMessage(
    message: SchedulerRequestMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: SchedulerResponseMessage) => void,
  ): Promise<void> {
    try {
      // Input validation
      if (!message || typeof message !== "object") {
        sendResponse({
          type: "SCHEDULER_ERROR_RESPONSE" as any,
          requestId: "unknown",
          success: false,
          error: "Invalid message format",
        });
        return;
      }

      // Validate request ID
      let requestId: string;
      try {
        requestId = SchedulerSanitizer.validateRequestId(message.requestId);
      } catch (_error) {
        sendResponse({
          type: "SCHEDULER_ERROR_RESPONSE" as any,
          requestId: "invalid",
          success: false,
          error: "Invalid request ID",
        });
        return;
      }

      // Rate limiting check (per tab/origin)
      const identifier = sender.tab?.url || sender.origin || "unknown";
      if (!SchedulerSanitizer.checkRateLimit(identifier, 30, 60000)) {
        // 30 requests per minute
        sendResponse({
          type: `${message.type}_RESPONSE` as any,
          requestId,
          success: false,
          error: "Rate limit exceeded. Please try again later.",
        });
        return;
      }

      if (!isSchedulerInitialized()) {
        sendResponse({
          type: `${message.type}_RESPONSE` as any,
          requestId,
          success: false,
          error: "Scheduler not initialized",
        });
        return;
      }

      const response = await SchedulerMessageHandlers.processMessage(message);
      sendResponse(response);
    } catch (error) {
      logger.error(`Error handling scheduler message ${message.type}:`, error);
      sendResponse({
        type: `${message.type}_RESPONSE` as any,
        requestId: message.requestId || "unknown",
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private static async processMessage(
    message: SchedulerRequestMessage,
  ): Promise<SchedulerResponseMessage> {
    const schedulerService = getSchedulerService();
    const _jobExecutor = getJobExecutor();

    switch (message.type) {
      case "SCHEDULER_CREATE_JOB": {
        const msg = message as CreateJobMessage;
        try {
          // Sanitize and validate input
          const sanitizedOptions = SchedulerSanitizer.sanitizeCreateJobOptions(msg.options);
          const job = await schedulerService.createJob(sanitizedOptions);
          return {
            type: "SCHEDULER_CREATE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: true,
            job,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_CREATE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_UPDATE_JOB": {
        const msg = message as UpdateJobMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          const sanitizedUpdates = SchedulerSanitizer.sanitizeUpdateJobOptions(msg.updates);
          const job = await schedulerService.updateJob(sanitizedJobId, sanitizedUpdates);
          return {
            type: "SCHEDULER_UPDATE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: true,
            job: job || undefined,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_UPDATE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_DELETE_JOB": {
        const msg = message as DeleteJobMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          const deleted = await schedulerService.deleteJob(sanitizedJobId);
          return {
            type: "SCHEDULER_DELETE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: deleted,
            error: deleted ? undefined : "Job not found",
          };
        } catch (error) {
          return {
            type: "SCHEDULER_DELETE_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_GET_JOB": {
        const msg = message as GetJobMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          const job = await schedulerService.getJob(sanitizedJobId);
          return {
            type: "SCHEDULER_GET_JOB_RESPONSE",
            requestId: msg.requestId,
            success: true,
            job: job || undefined,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_GET_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_GET_ALL_JOBS": {
        const msg = message as GetAllJobsMessage;
        const jobs = await schedulerService.getAllJobs();
        return {
          type: "SCHEDULER_GET_ALL_JOBS_RESPONSE",
          requestId: msg.requestId,
          success: true,
          jobs,
        };
      }

      case "SCHEDULER_TRIGGER_JOB": {
        const msg = message as TriggerJobMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          await schedulerService.triggerJob(sanitizedJobId);
          return {
            type: "SCHEDULER_TRIGGER_JOB_RESPONSE",
            requestId: msg.requestId,
            success: true,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_TRIGGER_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_VALIDATE_CRON": {
        const msg = message as ValidateCronMessage;
        try {
          // Basic sanitization for cron expression (validation will be done by CronValidator)
          if (typeof msg.expression !== "string" || msg.expression.length > 50) {
            throw new Error("Invalid cron expression format");
          }
          const sanitizedExpression = msg.expression.trim();
          const validation = CronValidator.validate(sanitizedExpression);
          return {
            type: "SCHEDULER_VALIDATE_CRON_RESPONSE",
            requestId: msg.requestId,
            success: true,
            isValid: validation.isValid,
            humanReadable: validation.humanReadable,
            nextRun: validation.nextRun,
            warnings: validation.warnings,
            suggestions: validation.suggestions,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_VALIDATE_CRON_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
            isValid: false,
          };
        }
      }

      case "SCHEDULER_GET_JOB_STATS": {
        const msg = message as GetJobStatsMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          const stats = await schedulerService.getJobStats(sanitizedJobId);
          return {
            type: "SCHEDULER_GET_JOB_STATS_RESPONSE",
            requestId: msg.requestId,
            success: true,
            stats,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_GET_JOB_STATS_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_GET_JOB_EXECUTIONS": {
        const msg = message as GetJobExecutionsMessage;
        try {
          // Sanitize and validate input
          const sanitizedJobId = SchedulerSanitizer.validateJobId(msg.jobId);
          const executions = await schedulerService.getJobExecutions(sanitizedJobId);
          return {
            type: "SCHEDULER_GET_JOB_EXECUTIONS_RESPONSE",
            requestId: msg.requestId,
            success: true,
            executions,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_GET_JOB_EXECUTIONS_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_GET_STATS": {
        const msg = message as GetSchedulerStatsMessage;
        const stats = await schedulerService.getStats();
        return {
          type: "SCHEDULER_GET_STATS_RESPONSE",
          requestId: msg.requestId,
          success: true,
          stats,
        };
      }

      case "SCHEDULER_CONVERT_CHAT_TO_JOB": {
        const msg = message as ConvertChatToJobMessage;
        try {
          // Sanitize and validate input before creating job
          const jobOptions = {
            name: msg.jobName,
            task: SchedulerMessageHandlers.extractTaskFromMessages(msg.messages),
            cronExpression: msg.cronExpression,
            tabId: msg.tabId,
            selectedTabIds: msg.selectedTabIds,
            sourceType: "chat" as const,
            chatSessionId: msg.sessionId,
            originalMessages: msg.messages,
          };

          const sanitizedOptions = SchedulerSanitizer.sanitizeCreateJobOptions(jobOptions);
          const job = await schedulerService.createJob(sanitizedOptions);

          return {
            type: "SCHEDULER_CONVERT_CHAT_TO_JOB_RESPONSE",
            requestId: msg.requestId,
            success: true,
            job,
          };
        } catch (error) {
          return {
            type: "SCHEDULER_CONVERT_CHAT_TO_JOB_RESPONSE",
            requestId: msg.requestId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }

      case "SCHEDULER_GET_CRON_PRESETS": {
        const msg = message as GetCronPresetsMessage;
        const presets = msg.category
          ? CronValidator.getPresetsByCategory(msg.category as any)
          : CronValidator.PRESETS;

        return {
          type: "SCHEDULER_GET_CRON_PRESETS_RESPONSE",
          requestId: msg.requestId,
          success: true,
          presets,
        };
      }

      default:
        return {
          type: "SCHEDULER_ERROR_RESPONSE" as any,
          requestId: message.requestId,
          success: false,
          error: `Unknown message type: ${(message as any).type}`,
        };
    }
  }

  /**
   * Extract main task from chat messages
   */
  private static extractTaskFromMessages(messages: any[]): string {
    // Find the last user message as the main task
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].actor === "user" && messages[i].content.trim()) {
        return messages[i].content.trim();
      }
    }

    // If no user message found, use the first non-empty message
    for (const message of messages) {
      if (message.content?.trim()) {
        return message.content.trim();
      }
    }

    return "Scheduled task from chat";
  }

  /**
   * Check if a message is a scheduler message
   */
  static isSchedulerMessage(message: any): boolean {
    return message?.type?.startsWith("SCHEDULER_");
  }

  /**
   * Generate a unique request ID
   */
  static generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
