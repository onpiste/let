import type { CreateJobOptions, JobListOptions, ScheduledJob, UpdateJobOptions } from "../types";
import { SchedulerStorage } from "./base";

const JOBS_KEY = "scheduler_jobs";
const MAX_CACHE_SIZE = 1000; // Prevent unlimited cache growth
const SAVE_DEBOUNCE_MS = 500; // Debounce frequent saves

export class JobsStore {
  private storage: SchedulerStorage;
  private cache: Map<string, ScheduledJob> = new Map();
  private initialized = false;
  private saveTimeout: NodeJS.Timeout | null = null;
  private isDirty = false;

  constructor() {
    this.storage = new SchedulerStorage("local");
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      const jobs = await this.storage.get<Record<string, ScheduledJob>>(JOBS_KEY);
      if (jobs && typeof jobs === "object") {
        // Validate and load jobs
        Object.entries(jobs).forEach(([id, job]) => {
          if (this.isValidJob(job)) {
            this.cache.set(id, job);
          } else {
            console.warn(`Invalid job data for ${id}, skipping...`);
          }
        });
      }

      this.initialized = true;
    } catch (error) {
      console.error("Failed to initialize JobsStore:", error);
      this.initialized = true; // Continue with empty cache
    }
  }

  /**
   * Validate job data structure
   */
  private isValidJob(job: any): job is ScheduledJob {
    return (
      job &&
      typeof job === "object" &&
      typeof job.id === "string" &&
      typeof job.name === "string" &&
      typeof job.task === "string" &&
      typeof job.cronExpression === "string" &&
      typeof job.isActive === "boolean" &&
      typeof job.createdAt === "number" &&
      ["chat", "manual"].includes(job.sourceType)
    );
  }

  /**
   * Debounced save to prevent frequent writes
   */
  private scheduleCache(): void {
    this.isDirty = true;

    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    this.saveTimeout = setTimeout(() => {
      this.flushCache().catch((error) => {
        console.error("Failed to flush job cache:", error);
      });
    }, SAVE_DEBOUNCE_MS);
  }

  /**
   * Immediately flush cache to storage
   */
  private async flushCache(): Promise<void> {
    if (!this.isDirty) {
      return;
    }

    try {
      // Enforce cache size limit
      if (this.cache.size > MAX_CACHE_SIZE) {
        await this.evictOldestJobs();
      }

      const jobs: Record<string, ScheduledJob> = {};
      this.cache.forEach((job, id) => {
        jobs[id] = job;
      });

      await this.storage.set(JOBS_KEY, jobs);
      this.isDirty = false;

      if (this.saveTimeout) {
        clearTimeout(this.saveTimeout);
        this.saveTimeout = null;
      }
    } catch (error) {
      console.error("Failed to save job cache:", error);
      throw error;
    }
  }

  /**
   * Evict oldest jobs when cache is full
   */
  private async evictOldestJobs(): Promise<void> {
    const jobs = Array.from(this.cache.values());

    // Sort by last activity (lastRunAt or createdAt)
    jobs.sort((a, b) => {
      const aTime = a.lastRunAt || a.createdAt;
      const bTime = b.lastRunAt || b.createdAt;
      return aTime - bTime; // Oldest first
    });

    // Keep only active jobs and most recent inactive jobs
    const toRemove = Math.floor(MAX_CACHE_SIZE * 0.1); // Remove 10% oldest
    const jobsToRemove = jobs
      .filter((job) => !job.isActive) // Only remove inactive jobs
      .slice(0, toRemove);

    jobsToRemove.forEach((job) => {
      this.cache.delete(job.id);
    });
  }

  /**
   * Legacy saveCache method - now uses debounced approach
   */
  private async saveCache(): Promise<void> {
    this.isDirty = true;
    await this.flushCache();
  }

  private generateId(): string {
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  async createJob(options: CreateJobOptions): Promise<ScheduledJob> {
    await this.initialize();

    const job: ScheduledJob = {
      id: this.generateId(),
      name: options.name,
      description: options.description,
      cronExpression: options.cronExpression,
      task: options.task,
      tabId: options.tabId,
      selectedTabIds: options.selectedTabIds,
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      runCount: 0,
      maxRuns: options.maxRuns,
      sourceType: options.sourceType || "manual",
      chatSessionId: options.chatSessionId,
      originalMessages: options.originalMessages,
    };

    this.cache.set(job.id, job);
    await this.saveCache();

    return job;
  }

  async getJob(id: string): Promise<ScheduledJob | null> {
    await this.initialize();
    return this.cache.get(id) || null;
  }

  async getAllJobs(options: JobListOptions = {}): Promise<ScheduledJob[]> {
    await this.initialize();

    let jobs = Array.from(this.cache.values());

    if (options.activeOnly) {
      jobs = jobs.filter((job) => job.isActive);
    }

    // Sort
    const sortBy = options.sortBy || "createdAt";
    const sortOrder = options.sortOrder || "desc";
    jobs.sort((a, b) => {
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
      jobs = jobs.slice(start, end);
    }

    return jobs;
  }

  async updateJob(id: string, updates: UpdateJobOptions): Promise<ScheduledJob | null> {
    await this.initialize();

    const job = this.cache.get(id);
    if (!job) {
      return null;
    }

    const updatedJob: ScheduledJob = {
      ...job,
      ...updates,
      updatedAt: Date.now(),
    };

    this.cache.set(id, updatedJob);
    await this.saveCache();

    return updatedJob;
  }

  async deleteJob(id: string): Promise<boolean> {
    await this.initialize();

    if (!this.cache.has(id)) {
      return false;
    }

    this.cache.delete(id);
    await this.saveCache();

    return true;
  }

  async updateJobStats(
    id: string,
    stats: { lastRunAt?: number; runCount?: number; nextRunAt?: number },
  ): Promise<void> {
    await this.initialize();

    const job = this.cache.get(id);
    if (!job) {
      return;
    }

    const updatedJob: ScheduledJob = {
      ...job,
      ...stats,
      updatedAt: Date.now(),
    };

    this.cache.set(id, updatedJob);
    this.scheduleCache(); // Use debounced save for frequent stats updates
  }

  async getJobsByNextRunTime(beforeTime: number): Promise<ScheduledJob[]> {
    await this.initialize();

    return Array.from(this.cache.values()).filter(
      (job) => job.isActive && job.nextRunAt && job.nextRunAt <= beforeTime,
    );
  }

  onJobsChanged(callback: (jobs: ScheduledJob[]) => void): void {
    this.storage.onChanged((changes) => {
      if (changes[JOBS_KEY]) {
        // Update cache
        const newJobs = changes[JOBS_KEY].newValue as Record<string, ScheduledJob>;
        this.cache.clear();
        if (newJobs && typeof newJobs === "object") {
          Object.entries(newJobs).forEach(([id, job]) => {
            if (this.isValidJob(job)) {
              this.cache.set(id, job);
            }
          });
        }
        // Notify callback
        callback(Array.from(this.cache.values()));
      }
    });
  }

  /**
   * Clean up resources and flush pending saves
   */
  async cleanup(): Promise<void> {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }

    // Force flush any pending changes
    if (this.isDirty) {
      try {
        await this.flushCache();
      } catch (error) {
        console.error("Failed to flush cache during cleanup:", error);
      }
    }

    this.cache.clear();
    this.initialized = false;
    this.isDirty = false;
  }

  /**
   * Get cache size and health statistics
   */
  getCacheStats(): {
    size: number;
    maxSize: number;
    isDirty: boolean;
    initialized: boolean;
    hasPendingSave: boolean;
  } {
    return {
      size: this.cache.size,
      maxSize: MAX_CACHE_SIZE,
      isDirty: this.isDirty,
      initialized: this.initialized,
      hasPendingSave: this.saveTimeout !== null,
    };
  }
}
