import BrowserContext from "../../browser/context";
import { CronCalculator, CronParser } from "../cron";
import type { JobExecutor } from "../job-executor";
import { ExecutionsStore, JobsStore } from "../storage";
import type { CreateJobOptions, ScheduledJob, SchedulerEvent, UpdateJobOptions } from "../types";
import { SchedulerEventType } from "../types";
import { AlarmManager } from "./alarm-manager";

/**
 * Main scheduler service that coordinates job management, alarm scheduling, and execution
 */

export class SchedulerService {
  private jobsStore: JobsStore;
  private executionsStore: ExecutionsStore;
  private eventListeners: Map<SchedulerEventType, Set<(event: SchedulerEvent) => void>> = new Map();
  private isInitialized = false;
  private jobExecutor: JobExecutor | null = null; // Will be set during initialization
  private activeExecutionByJobId: Map<string, string> = new Map();
  private latestActiveJobId: string | null = null;

  constructor() {
    this.jobsStore = new JobsStore();
    this.executionsStore = new ExecutionsStore();
  }

  /**
   * Set job executor (called during initialization)
   */
  setJobExecutor(jobExecutor: JobExecutor): void {
    this.jobExecutor = jobExecutor;
  }

  /**
   * Initialize the scheduler service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    // Initialize storage
    await this.jobsStore.initialize();
    await this.executionsStore.initialize();

    // Set up alarm listener
    AlarmManager.onAlarm(this.handleAlarm.bind(this));

    // Reschedule all active jobs on startup
    await this.rescheduleActiveJobs();

    this.isInitialized = true;
    this.emitEvent(SchedulerEventType.SCHEDULER_STARTED, "", {});
  }

  /**
   * Shutdown the scheduler service
   */
  async shutdown(): Promise<void> {
    if (!this.isInitialized) {
      return;
    }

    // Clear all alarms
    await AlarmManager.clearAllSchedulerAlarms();

    this.isInitialized = false;
    this.emitEvent(SchedulerEventType.SCHEDULER_STOPPED, "", {});
  }

  /**
   * Create a new scheduled job
   */
  async createJob(options: CreateJobOptions): Promise<ScheduledJob> {
    await this.ensureInitialized();

    // Validate cron expression
    const parseResult = CronParser.parse(options.cronExpression);
    if (!parseResult.isValid) {
      throw new Error(`Invalid cron expression: ${parseResult.error}`);
    }

    // Create job
    const job = await this.jobsStore.createJob(options);

    // Calculate and set next run time
    const nextRun = CronCalculator.calculateNextRun(parseResult.components!);
    await this.jobsStore.updateJobStats(job.id, { nextRunAt: nextRun });

    // Schedule the alarm
    await this.scheduleJob(job.id, nextRun);

    this.emitEvent(SchedulerEventType.JOB_CREATED, job.id, { job });
    return job;
  }

  /**
   * Get a job by ID
   */
  async getJob(jobId: string): Promise<ScheduledJob | null> {
    await this.ensureInitialized();
    return this.jobsStore.getJob(jobId);
  }

  /**
   * Get all jobs
   */
  async getAllJobs(): Promise<ScheduledJob[]> {
    await this.ensureInitialized();
    return this.jobsStore.getAllJobs();
  }

  /**
   * Update a job
   */
  async updateJob(jobId: string, updates: UpdateJobOptions): Promise<ScheduledJob | null> {
    await this.ensureInitialized();

    const job = await this.jobsStore.getJob(jobId);
    if (!job) {
      return null;
    }

    // If cron expression is being updated, validate it
    if (updates.cronExpression) {
      const parseResult = CronParser.parse(updates.cronExpression);
      if (!parseResult.isValid) {
        throw new Error(`Invalid cron expression: ${parseResult.error}`);
      }
    }

    // Update the job
    const updatedJob = await this.jobsStore.updateJob(jobId, updates);
    if (!updatedJob) {
      return null;
    }

    // If the job was activated/deactivated or schedule changed, update alarm
    if (updates.isActive !== undefined || updates.cronExpression) {
      if (updatedJob.isActive) {
        const parseResult = CronParser.parse(updatedJob.cronExpression);
        if (parseResult.isValid && parseResult.components) {
          const nextRun = CronCalculator.calculateNextRun(parseResult.components);
          await this.jobsStore.updateJobStats(jobId, { nextRunAt: nextRun });
          await this.scheduleJob(jobId, nextRun);
        }
      } else {
        await this.unscheduleJob(jobId);
      }
    }

    this.emitEvent(SchedulerEventType.JOB_UPDATED, jobId, { job: updatedJob });
    return updatedJob;
  }

  /**
   * Delete a job
   */
  async deleteJob(jobId: string): Promise<boolean> {
    await this.ensureInitialized();

    // Unschedule the job
    await this.unscheduleJob(jobId);

    // Delete the job
    const deleted = await this.jobsStore.deleteJob(jobId);

    // Delete execution history
    if (deleted) {
      await this.executionsStore.deleteExecutionsForJob(jobId);
      this.emitEvent(SchedulerEventType.JOB_DELETED, jobId, {});
    }

    return deleted;
  }

  /**
   * Get job execution history
   */
  async getJobExecutions(jobId: string): Promise<any[]> {
    await this.ensureInitialized();
    return this.executionsStore.getExecutions({ jobId, limit: 50 });
  }

  /**
   * Get job execution statistics
   */
  async getJobStats(jobId: string): Promise<any> {
    await this.ensureInitialized();
    return this.executionsStore.getJobExecutionStats(jobId);
  }

  /**
   * Manually trigger a job execution
   */
  async triggerJob(jobId: string): Promise<void> {
    await this.ensureInitialized();

    const job = await this.jobsStore.getJob(jobId);
    if (!job) {
      throw new Error("Job not found");
    }

    // Execute the job immediately (this will be implemented in the job-executor)
    await this.executeJob(job);
  }

  /**
   * Schedule an alarm for a job
   */
  private async scheduleJob(jobId: string, when: number): Promise<void> {
    try {
      await AlarmManager.createAlarm(jobId, when);
      this.emitEvent(SchedulerEventType.JOB_SCHEDULED, jobId, { scheduledTime: when });
    } catch (error) {
      console.error(`Failed to schedule job ${jobId}:`, error);
      throw error;
    }
  }

  /**
   * Unschedule an alarm for a job
   */
  private async unscheduleJob(jobId: string): Promise<void> {
    await AlarmManager.clearAlarm(jobId);
  }

  /**
   * Handle Chrome alarm events
   */
  private async handleAlarm(alarm: chrome.alarms.Alarm): Promise<void> {
    const jobId = AlarmManager.getJobIdFromAlarmName(alarm.name);
    if (!jobId) {
      return;
    }

    const job = await this.jobsStore.getJob(jobId);
    if (!job) {
      // Job was deleted, clean up the alarm
      await AlarmManager.clearAlarm(jobId);
      return;
    }

    if (!job.isActive) {
      // Job is inactive, don't execute
      return;
    }

    // Execute the job
    await this.executeJob(job);
  }

  /**
   * Execute a job using the integrated JobExecutor
   */
  private async executeJob(job: ScheduledJob): Promise<void> {
    this.emitEvent(SchedulerEventType.JOB_STARTED, job.id, { job });

    if (!this.jobExecutor) {
      console.error(`Job executor not available for job ${job.id}`);
      this.emitEvent(SchedulerEventType.JOB_FAILED, job.id, {
        job,
        error: "Job executor not available",
      });
      return;
    }

    try {
      // Update job stats before execution
      const runCount = job.runCount + 1;
      await this.jobsStore.updateJobStats(job.id, {
        lastRunAt: Date.now(),
        runCount,
      });

      // Create browser context
      const browserContext = new BrowserContext({});

      // Execute the job through JobExecutor
      const execution = await this.jobExecutor.executeJob(
        job,
        browserContext,
        (event: any) => {
          // Forward execution progress events
          this.emitEvent(SchedulerEventType.JOB_STARTED, job.id, {
            job,
            executionProgress: event,
          });
        },
        {
          onExecutionStarted: (executionId) => {
            this.activeExecutionByJobId.set(job.id, executionId);
            this.latestActiveJobId = job.id;
          },
          onExecutionFinished: (executionId) => {
            const mappedExecutionId = this.activeExecutionByJobId.get(job.id);
            if (mappedExecutionId === executionId) {
              this.activeExecutionByJobId.delete(job.id);
            }
            if (this.latestActiveJobId === job.id) {
              const activeJobIds = Array.from(this.activeExecutionByJobId.keys());
              this.latestActiveJobId =
                activeJobIds.length > 0 ? activeJobIds[activeJobIds.length - 1] : null;
            }
          },
        },
      );

      // Calculate and schedule next run if successful
      const parseResult = CronParser.parse(job.cronExpression);
      if (parseResult.isValid && parseResult.components) {
        const nextRun = CronCalculator.calculateNextRun(parseResult.components);
        await this.jobsStore.updateJobStats(job.id, { nextRunAt: nextRun });

        // Check if job should continue running
        if (!job.maxRuns || runCount < job.maxRuns) {
          if (job.isActive) {
            // Only reschedule if still active
            await this.scheduleJob(job.id, nextRun);
          }
        } else {
          // Max runs reached, deactivate job
          await this.updateJob(job.id, { isActive: false });
        }
      }

      // Emit appropriate completion event
      if (execution.success) {
        this.emitEvent(SchedulerEventType.JOB_COMPLETED, job.id, { job, execution });
      } else {
        this.emitEvent(SchedulerEventType.JOB_FAILED, job.id, {
          job,
          execution,
          error: execution.error || "Job execution failed",
        });

        // Check for repeated failures and potentially disable job
        await this.handleJobFailure(job);
      }
    } catch (error) {
      console.error(`Job execution failed for ${job.id}:`, error);

      // Create failed execution record
      try {
        const execution = await this.executionsStore.createExecution(job.id, {
          tabId: job.tabId,
        });
        await this.executionsStore.updateExecution(execution.id, {
          finishedAt: Date.now(),
          success: false,
          error: error instanceof Error ? error.message : String(error),
        });

        this.emitEvent(SchedulerEventType.JOB_FAILED, job.id, {
          job,
          execution,
          error: String(error),
        });
      } catch (execError) {
        console.error(`Failed to create execution record for ${job.id}:`, execError);
        this.emitEvent(SchedulerEventType.JOB_FAILED, job.id, { job, error: String(error) });
      }

      // Handle failure
      await this.handleJobFailure(job);
    }
  }

  /**
   * Handle job failure and potentially disable job after repeated failures
   */
  private async handleJobFailure(job: ScheduledJob): Promise<void> {
    try {
      const recentFailures = await this.getRecentJobFailures(job.id);
      const maxConsecutiveFailures = 5; // Configurable threshold

      if (recentFailures >= maxConsecutiveFailures) {
        console.warn(`Disabling job ${job.id} due to ${recentFailures} consecutive failures`);
        await this.updateJob(job.id, { isActive: false });

        this.emitEvent(SchedulerEventType.JOB_CANCELLED, job.id, {
          job,
          reason: `Disabled after ${recentFailures} consecutive failures`,
        });
      }
    } catch (error) {
      console.error(`Failed to handle job failure for ${job.id}:`, error);
    }
  }

  /**
   * Get recent failure count for a job
   */
  private async getRecentJobFailures(jobId: string): Promise<number> {
    try {
      const recentExecutions = await this.executionsStore.getExecutions({
        jobId,
        limit: 10,
      });

      // Count consecutive failures from most recent
      let consecutiveFailures = 0;
      for (const execution of recentExecutions) {
        if (execution.success === false) {
          consecutiveFailures++;
        } else if (execution.success === true) {
          break; // Stop at first success
        }
      }

      return consecutiveFailures;
    } catch (error) {
      console.error("Failed to get recent failures:", error);
      return 0;
    }
  }

  /**
   * Reschedule all active jobs on startup
   */
  private async rescheduleActiveJobs(): Promise<void> {
    const jobs = await this.jobsStore.getAllJobs({ activeOnly: true });

    for (const job of jobs) {
      const parseResult = CronParser.parse(job.cronExpression);
      if (parseResult.isValid && parseResult.components) {
        const nextRun = CronCalculator.calculateNextRun(parseResult.components);
        await this.jobsStore.updateJobStats(job.id, { nextRunAt: nextRun });
        await this.scheduleJob(job.id, nextRun);
      }
    }
  }

  /**
   * Event system
   */
  addEventListener(eventType: SchedulerEventType, listener: (event: SchedulerEvent) => void): void {
    if (!this.eventListeners.has(eventType)) {
      this.eventListeners.set(eventType, new Set());
    }
    this.eventListeners.get(eventType)!.add(listener);
  }

  removeEventListener(
    eventType: SchedulerEventType,
    listener: (event: SchedulerEvent) => void,
  ): void {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      listeners.delete(listener);
    }
  }

  private emitEvent(type: SchedulerEventType, jobId: string, data: any): void {
    const event: SchedulerEvent = {
      type,
      jobId,
      timestamp: Date.now(),
      data,
    };

    const listeners = this.eventListeners.get(type);
    if (listeners) {
      listeners.forEach((listener) => {
        try {
          listener(event);
        } catch (error) {
          console.error("Error in scheduler event listener:", error);
        }
      });
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  /**
   * Get scheduler statistics
   */
  async getStats(): Promise<{
    totalJobs: number;
    activeJobs: number;
    totalExecutions: number;
    nextJobRun: { jobId: string; nextRun: number } | null;
  }> {
    await this.ensureInitialized();

    const allJobs = await this.jobsStore.getAllJobs();
    const activeJobs = allJobs.filter((job) => job.isActive);

    // Find next job to run
    const jobsWithNextRun = activeJobs.filter((job) => job.nextRunAt);
    const nextJob =
      jobsWithNextRun.length > 0
        ? jobsWithNextRun.reduce((earliest, current) =>
            (current.nextRunAt || 0) < (earliest.nextRunAt || 0) ? current : earliest,
          )
        : null;

    // Get total executions (this is a simplified count)
    const allExecutions = await this.executionsStore.getExecutions({ limit: 1000 });

    return {
      totalJobs: allJobs.length,
      activeJobs: activeJobs.length,
      totalExecutions: allExecutions.length,
      nextJobRun: nextJob ? { jobId: nextJob.id, nextRun: nextJob.nextRunAt || 0 } : null,
    };
  }

  async cancelRunningJob(jobId?: string): Promise<boolean> {
    if (!this.jobExecutor) {
      return false;
    }

    const targetJobId = jobId || this.latestActiveJobId;
    if (!targetJobId) {
      return false;
    }

    const executionId = this.activeExecutionByJobId.get(targetJobId);
    if (!executionId) {
      return false;
    }

    const cancelled = await this.jobExecutor.cancelJobExecution(executionId);
    if (cancelled) {
      this.emitEvent(SchedulerEventType.JOB_CANCELLED, targetJobId, {
        reason: "Cancellation requested by user",
        executionId,
      });
    }
    return cancelled;
  }

  async cancelCurrentExecution(): Promise<boolean> {
    return this.cancelRunningJob();
  }
}
