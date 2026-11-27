import { createLogger } from "@onpiste/logger";
import { DEFAULT_GENERAL_SETTINGS, firewallStore, generalSettingsStore } from "@onpiste/storage";
import { Executor } from "../agent/executor";
import type BrowserContext from "../browser/context";
import { sendToSidePanel } from "../side-panel/bridge";
import { ExecutionsStore } from "./storage";
import type { JobExecution, ScheduledJob } from "./types";

/**
 * Job executor that integrates scheduled jobs with the existing Executor system
 * This adapter allows scheduled jobs to run using the same agent framework
 * used for interactive chat sessions.
 */

const logger = createLogger("job-executor");

interface ActiveSchedulerExecution {
  executionId: string;
  jobId: string;
  taskId: string | null;
  browserContext: BrowserContext;
  executor: Executor | null;
  cancelRequested: boolean;
}

interface JobExecutionLifecycleHooks {
  onExecutionStarted?: (executionId: string) => void;
  onExecutionFinished?: (executionId: string) => void;
}

export class JobExecutor {
  private executionsStore: ExecutionsStore;
  private setupExecutorFunction: (
    taskId: string,
    task: string,
    browserContext: BrowserContext,
  ) => Promise<Executor>;
  private activeExecutions: Map<string, ActiveSchedulerExecution>;

  constructor(
    setupExecutorFunction: (
      taskId: string,
      task: string,
      browserContext: BrowserContext,
    ) => Promise<Executor>,
  ) {
    this.executionsStore = new ExecutionsStore();
    this.setupExecutorFunction = setupExecutorFunction;
    this.activeExecutions = new Map();
  }

  async initialize(): Promise<void> {
    await this.executionsStore.initialize();
  }

  /**
   * Execute a scheduled job using the existing Executor system
   */
  async executeJob(
    job: ScheduledJob,
    browserContext: BrowserContext,
    onProgress?: (event: any) => void,
    hooks?: JobExecutionLifecycleHooks,
  ): Promise<JobExecution> {
    logger.info(`Executing scheduled job: ${job.name} (${job.id})`);

    // Create execution record
    const execution = await this.executionsStore.createExecution(job.id, {
      tabId: job.tabId,
      url: "pending",
    });
    this.registerActiveExecution(execution.id, job.id, browserContext);
    hooks?.onExecutionStarted?.(execution.id);

    let executor: Executor | null = null;

    try {
      await this.applyBrowserContextDefaults(browserContext);

      let activeTabId: number | null = null;

      // Switch to target tab if specified, otherwise pick a runnable tab or open a new one.
      const targetTabId = await this.resolveTargetTabId(job);
      if (targetTabId) {
        await browserContext.switchTab(targetTabId);
        activeTabId = targetTabId;
      } else {
        const homePageUrl =
          browserContext.getConfig().homePageUrl || DEFAULT_GENERAL_SETTINGS.homePageUrl;
        logger.info("No suitable tab found, opening a new tab for execution", {
          jobId: job.id,
          homePageUrl,
        });
        const page = await browserContext.openTab(homePageUrl);
        activeTabId = page.tabId;
      }

      // Best-effort: if the task includes a URL (manual jobs), navigate to it before execution.
      if (job.sourceType === "manual") {
        const taskUrl = this.extractFirstUrlFromTask(job.task);
        if (taskUrl) {
          try {
            logger.info("Pre-navigating to task URL", { jobId: job.id, taskUrl });
            await browserContext.navigateTo(taskUrl);
          } catch (error) {
            logger.error("Failed to pre-navigate to task URL", {
              jobId: job.id,
              taskUrl,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }
      }

      if (activeTabId !== null) {
        await this.openSidePanelForTab(activeTabId);
        await this.notifySidePanelToPrepare(job, activeTabId);
      }

      // Prepare task with context if from chat
      let taskWithContext = job.task;
      if (job.sourceType === "chat" && job.originalMessages) {
        taskWithContext = this.prepareTaskFromChat(job);
      }

      // Generate unique task ID for this execution
      const taskId = `scheduled_${job.id}_${Date.now()}`;

      // Setup executor using the existing function from background/index.ts
      executor = await this.setupExecutorFunction(taskId, taskWithContext, browserContext);
      const activeExecution = this.activeExecutions.get(execution.id);
      if (activeExecution) {
        activeExecution.executor = executor;
        activeExecution.taskId = taskId;
      }

      // Handle stop requests that arrive during setup before executor is ready.
      if (activeExecution?.cancelRequested) {
        await executor.cancel();
      }

      // Subscribe to execution events (forward to scheduler listeners and side panel if open)
      executor.subscribeExecutionEvents(async (event: any) => {
        if (onProgress) {
          onProgress(event);
        }
        sendToSidePanel(event);
      });

      // Execute the task
      const result = await executor.execute();

      // Update execution record with success
      const finishedExecution = await this.executionsStore.updateExecution(execution.id, {
        finishedAt: Date.now(),
        success: true,
        result,
        executionContext: {
          tabId: job.tabId,
          url: await this.getCurrentUrl(browserContext),
        },
      });

      logger.info(`Job execution completed successfully: ${job.id}`);
      return finishedExecution!;
    } catch (error) {
      logger.error(`Job execution failed: ${job.id}`, error);

      // Update execution record with failure
      const failedExecution = await this.executionsStore.updateExecution(execution.id, {
        finishedAt: Date.now(),
        success: false,
        error: error instanceof Error ? error.message : String(error),
        executionContext: {
          tabId: job.tabId,
          url: await this.getCurrentUrl(browserContext),
        },
      });

      return failedExecution!;
    } finally {
      try {
        if (executor) {
          await executor.cleanup();
        } else {
          await browserContext.cleanup();
        }
      } catch (cleanupError) {
        logger.warn("Failed to cleanup scheduler execution context", {
          jobId: job.id,
          executionId: execution.id,
          error: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
        });
      } finally {
        this.unregisterActiveExecution(execution.id);
        hooks?.onExecutionFinished?.(execution.id);
      }
    }
  }

  private registerActiveExecution(
    executionId: string,
    jobId: string,
    browserContext: BrowserContext,
  ): void {
    this.activeExecutions.set(executionId, {
      executionId,
      jobId,
      taskId: null,
      browserContext,
      executor: null,
      cancelRequested: false,
    });
  }

  private unregisterActiveExecution(executionId: string): void {
    this.activeExecutions.delete(executionId);
  }

  /**
   * Resolve the best tab for job execution.
   */
  private async resolveTargetTabId(job: ScheduledJob): Promise<number | null> {
    if (job.tabId) {
      return job.tabId;
    }

    if (job.selectedTabIds && job.selectedTabIds.length > 0) {
      for (const tabId of job.selectedTabIds) {
        try {
          const tab = await chrome.tabs.get(tabId);
          if (tab?.id && tab.url && /^https?:\/\//i.test(tab.url)) {
            return tab.id;
          }
        } catch {
          // Ignore missing/closed tabs and continue.
        }
      }
    }

    const tabs = await chrome.tabs.query({ currentWindow: true });
    const runnableTab = tabs.find((tab) => tab.id && tab.url && /^https?:\/\//i.test(tab.url));
    return runnableTab?.id ?? null;
  }

  private async applyBrowserContextDefaults(browserContext: BrowserContext): Promise<void> {
    try {
      const [generalSettings, firewall] = await Promise.all([
        generalSettingsStore.getSettings(),
        firewallStore.getFirewall(),
      ]);

      browserContext.updateConfig({
        homePageUrl: generalSettings.homePageUrl || DEFAULT_GENERAL_SETTINGS.homePageUrl,
        allowedUrls: firewall.enabled ? firewall.allowList : [],
        deniedUrls: firewall.enabled ? firewall.denyList : [],
      });
    } catch (error) {
      logger.error("Failed to apply scheduler browser context defaults", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async openSidePanelForTab(tabId: number): Promise<void> {
    try {
      await chrome.sidePanel.open({ tabId });
    } catch (error) {
      logger.warn("Failed to open side panel for scheduler job", {
        tabId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async notifySidePanelToPrepare(job: ScheduledJob, tabId: number): Promise<void> {
    try {
      const payload = {
        type: "SCHEDULER_PREPARE_TASK",
        jobId: job.id,
        task: job.task,
        tabId,
        selectedTabIds: job.selectedTabIds,
      };

      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const ok = await new Promise<boolean>((resolve) => {
          chrome.runtime.sendMessage(payload, () => {
            if (chrome.runtime.lastError) {
              resolve(false);
              return;
            }
            resolve(true);
          });
        });

        if (ok) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    } catch (error) {
      logger.warn("Failed to notify side panel for scheduler job", {
        jobId: job.id,
        tabId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private extractFirstUrlFromTask(task: string): string | null {
    const match = task.match(/https?:\/\/[^\s"'<>]+/i);
    return match ? match[0] : null;
  }

  /**
   * Prepare task from chat messages, similar to how it's done in background/index.ts
   */
  private prepareTaskFromChat(job: ScheduledJob): string {
    if (!job.originalMessages || job.originalMessages.length === 0) {
      return job.task;
    }

    // Extract context from original chat messages
    const context = job.originalMessages
      .filter((msg) => msg.actor === "user" || msg.actor === "system")
      .map((msg) => `${msg.actor}: ${msg.content}`)
      .join("\n");

    return `Previous conversation context:\n${context}\n\nScheduled task: ${job.task}`;
  }

  /**
   * Get current URL from browser context
   */
  private async getCurrentUrl(browserContext: BrowserContext): Promise<string> {
    try {
      const _currentPage = await browserContext.getCurrentPage();
      // This is a simplified implementation - the actual method might be different
      return "current_url"; // Placeholder - would need to access the actual URL
    } catch {
      return "unknown";
    }
  }

  /**
   * Test job execution without actually running it
   * Useful for validating job configuration
   */
  async validateJob(
    job: ScheduledJob,
    browserContext: BrowserContext,
  ): Promise<{
    isValid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];

    try {
      // Check if target tab exists (if specified)
      if (job.tabId) {
        try {
          const tab = await chrome.tabs.get(job.tabId);
          if (!tab) {
            issues.push(`Target tab ${job.tabId} not found`);
          }
        } catch {
          issues.push(`Cannot access target tab ${job.tabId}`);
        }
      }

      // Validate task content
      if (!job.task || job.task.trim().length === 0) {
        issues.push("Task content is empty");
      }

      // Check browser context availability
      if (!browserContext) {
        issues.push("Browser context is not available");
      }

      // Validate chat context if from chat source
      if (job.sourceType === "chat") {
        if (!job.chatSessionId) {
          issues.push("Chat session ID is missing for chat-sourced job");
        }
        if (!job.originalMessages || job.originalMessages.length === 0) {
          issues.push("Original chat messages are missing for chat-sourced job");
        }
      }
    } catch (error) {
      issues.push(`Validation error: ${error instanceof Error ? error.message : String(error)}`);
    }

    return {
      isValid: issues.length === 0,
      issues,
    };
  }

  /**
   * Get execution history for a job
   */
  async getJobExecutions(jobId: string): Promise<JobExecution[]> {
    await this.executionsStore.initialize();
    return this.executionsStore.getExecutions({ jobId, limit: 50 });
  }

  /**
   * Get execution statistics for a job
   */
  async getJobExecutionStats(jobId: string): Promise<{
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageDuration: number;
    lastExecution?: JobExecution;
  }> {
    await this.executionsStore.initialize();
    return this.executionsStore.getJobExecutionStats(jobId);
  }

  /**
   * Cancel a running job execution (if possible)
   * This would need integration with the Executor's cancel mechanism
   */
  async cancelJobExecution(executionId: string): Promise<boolean> {
    const activeExecution = this.activeExecutions.get(executionId);
    if (!activeExecution) {
      logger.info("Cancel requested for non-active execution", { executionId });
      return false;
    }

    activeExecution.cancelRequested = true;
    logger.info("Cancel requested for active scheduler execution", {
      executionId,
      jobId: activeExecution.jobId,
      taskId: activeExecution.taskId,
    });

    if (activeExecution.executor) {
      await activeExecution.executor.cancel();
    }
    return true;
  }

  /**
   * Clean up old executions
   */
  async cleanupExecutions(olderThanDays: number = 30): Promise<number> {
    await this.executionsStore.initialize();
    return this.executionsStore.cleanupOldExecutions(olderThanDays);
  }
}
