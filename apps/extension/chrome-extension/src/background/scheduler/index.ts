import { createLogger } from "@onpiste/logger";
import type { Executor } from "../agent/executor";
import type BrowserContext from "../browser/context";
import { JobExecutor } from "./job-executor";
import { SchedulerService } from "./service/scheduler-service";

/**
 * Main scheduler module entry point
 * Exports the scheduler functionality and provides initialization
 */

const logger = createLogger("scheduler");

// Global instances
let schedulerService: SchedulerService | null = null;
let jobExecutor: JobExecutor | null = null;

/**
 * Initialize the scheduler system
 */
export async function initializeScheduler(
  setupExecutorFunction: (
    taskId: string,
    task: string,
    browserContext: BrowserContext,
  ) => Promise<Executor>,
): Promise<void> {
  try {
    logger.info("Initializing scheduler system...");

    // Create services
    schedulerService = new SchedulerService();
    jobExecutor = new JobExecutor(setupExecutorFunction);

    // Set up dependencies
    schedulerService.setJobExecutor(jobExecutor);

    // Initialize services (jobExecutor first)
    await jobExecutor.initialize();
    await schedulerService.initialize();

    logger.info("Scheduler system initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize scheduler:", error);
    throw error;
  }
}

/**
 * Shutdown the scheduler system
 */
export async function shutdownScheduler(): Promise<void> {
  try {
    logger.info("Shutting down scheduler system...");

    if (schedulerService) {
      await schedulerService.shutdown();
      schedulerService = null;
    }

    jobExecutor = null;

    logger.info("Scheduler system shut down successfully");
  } catch (error) {
    logger.error("Error during scheduler shutdown:", error);
    throw error;
  }
}

/**
 * Get the scheduler service instance
 */
export function getSchedulerService(): SchedulerService {
  if (!schedulerService) {
    throw new Error("Scheduler service not initialized. Call initializeScheduler() first.");
  }
  return schedulerService;
}

/**
 * Get the job executor instance
 */
export function getJobExecutor(): JobExecutor {
  if (!jobExecutor) {
    throw new Error("Job executor not initialized. Call initializeScheduler() first.");
  }
  return jobExecutor;
}

/**
 * Check if scheduler is initialized
 */
export function isSchedulerInitialized(): boolean {
  return schedulerService !== null && jobExecutor !== null;
}

export { CronCalculator, CronParser, type CronPreset, CronValidator } from "./cron";
export { AlarmManager } from "./service/alarm-manager";
// Re-export types and utilities for external use
export type {
  CreateJobOptions,
  CronComponents,
  CronParseResult,
  ExecutionListOptions,
  JobExecution,
  JobListOptions,
  ScheduledJob,
  SchedulerEvent,
  UpdateJobOptions,
} from "./types";
