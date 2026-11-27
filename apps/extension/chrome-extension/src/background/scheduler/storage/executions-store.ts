import type { ExecutionListOptions, JobExecution } from "../types";
import { SchedulerStorage } from "./base";

const EXECUTIONS_KEY = "scheduler_executions";
const MAX_EXECUTIONS = 1000; // Keep last 1000 executions

export class ExecutionsStore {
  private storage: SchedulerStorage;
  private cache: Map<string, JobExecution> = new Map();
  private initialized = false;

  constructor() {
    this.storage = new SchedulerStorage("local");
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    const executions = await this.storage.get<Record<string, JobExecution>>(EXECUTIONS_KEY);
    if (executions) {
      Object.entries(executions).forEach(([id, execution]) => {
        this.cache.set(id, execution);
      });
    }

    this.initialized = true;
  }

  private async saveCache(): Promise<void> {
    // Limit the number of stored executions
    if (this.cache.size > MAX_EXECUTIONS) {
      const sorted = Array.from(this.cache.values()).sort(
        (a, b) => (b.startedAt || 0) - (a.startedAt || 0),
      );
      this.cache.clear();
      sorted.slice(0, MAX_EXECUTIONS).forEach((execution) => {
        this.cache.set(execution.id, execution);
      });
    }

    const executions: Record<string, JobExecution> = {};
    this.cache.forEach((execution, id) => {
      executions[id] = execution;
    });
    await this.storage.set(EXECUTIONS_KEY, executions);
  }

  private generateId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  async createExecution(
    jobId: string,
    executionContext?: JobExecution["executionContext"],
  ): Promise<JobExecution> {
    await this.initialize();

    const execution: JobExecution = {
      id: this.generateId(),
      jobId,
      startedAt: Date.now(),
      executionContext,
    };

    this.cache.set(execution.id, execution);
    await this.saveCache();

    return execution;
  }

  async updateExecution(
    id: string,
    updates: {
      finishedAt?: number;
      success?: boolean;
      error?: string;
      result?: any;
      executionContext?: JobExecution["executionContext"];
    },
  ): Promise<JobExecution | null> {
    await this.initialize();

    const execution = this.cache.get(id);
    if (!execution) {
      return null;
    }

    const updatedExecution: JobExecution = {
      ...execution,
      ...updates,
    };

    this.cache.set(id, updatedExecution);
    await this.saveCache();

    return updatedExecution;
  }

  async getExecution(id: string): Promise<JobExecution | null> {
    await this.initialize();
    return this.cache.get(id) || null;
  }

  async getExecutions(options: ExecutionListOptions = {}): Promise<JobExecution[]> {
    await this.initialize();

    let executions = Array.from(this.cache.values());

    // Filter by jobId
    if (options.jobId) {
      executions = executions.filter((execution) => execution.jobId === options.jobId);
    }

    // Filter by success
    if (options.successOnly !== undefined) {
      executions = executions.filter((execution) => execution.success === options.successOnly);
    }

    // Sort
    const sortBy = options.sortBy || "startedAt";
    const sortOrder = options.sortOrder || "desc";
    executions.sort((a, b) => {
      const aValue = a[sortBy] || 0;
      const bValue = b[sortBy] || 0;
      if (sortOrder === "asc") {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      }
    });

    // Pagination
    if (options.offset || options.limit) {
      const start = options.offset || 0;
      const end = options.limit ? start + options.limit : undefined;
      executions = executions.slice(start, end);
    }

    return executions;
  }

  async getJobExecutionStats(jobId: string): Promise<{
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageDuration: number;
    lastExecution?: JobExecution;
  }> {
    await this.initialize();

    const executions = Array.from(this.cache.values()).filter(
      (execution) => execution.jobId === jobId,
    );

    if (executions.length === 0) {
      return {
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        averageDuration: 0,
      };
    }

    const completed = executions.filter((e) => e.finishedAt);
    const successful = completed.filter((e) => e.success === true);
    const failed = completed.filter((e) => e.success === false);

    const durations = completed
      .filter((e) => e.finishedAt && e.startedAt)
      .map((e) => e.finishedAt! - e.startedAt);

    const averageDuration =
      durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const lastExecution = executions.sort((a, b) => b.startedAt - a.startedAt)[0];

    return {
      totalExecutions: executions.length,
      successfulExecutions: successful.length,
      failedExecutions: failed.length,
      averageDuration,
      lastExecution,
    };
  }

  async deleteExecutionsForJob(jobId: string): Promise<number> {
    await this.initialize();

    const toDelete = Array.from(this.cache.entries()).filter(
      ([_, execution]) => execution.jobId === jobId,
    );

    toDelete.forEach(([id, _]) => {
      this.cache.delete(id);
    });

    if (toDelete.length > 0) {
      await this.saveCache();
    }

    return toDelete.length;
  }

  async cleanupOldExecutions(olderThanDays: number = 30): Promise<number> {
    await this.initialize();

    const cutoffTime = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
    const toDelete = Array.from(this.cache.entries()).filter(
      ([_, execution]) => execution.startedAt < cutoffTime,
    );

    toDelete.forEach(([id, _]) => {
      this.cache.delete(id);
    });

    if (toDelete.length > 0) {
      await this.saveCache();
    }

    return toDelete.length;
  }
}
