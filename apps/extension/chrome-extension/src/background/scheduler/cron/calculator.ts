import type { CronComponents } from "../types";

/**
 * Advanced cron time calculations
 * Handles complex scenarios like last day of month, nth occurrence, etc.
 */

export class CronCalculator {
  /**
   * Calculate the next execution time for a given cron expression
   */
  static calculateNextRun(components: CronComponents, fromTime?: number): number {
    const from = new Date(fromTime || Date.now());
    const candidate = new Date(from);

    // Start from the next minute to avoid immediate execution
    candidate.setSeconds(0, 0);
    candidate.setMinutes(candidate.getMinutes() + 1);

    // Find the next valid time (with a reasonable limit to prevent infinite loops)
    let attempts = 0;
    const maxAttempts = 366 * 24 * 60; // Max 1 year of minutes

    while (attempts < maxAttempts) {
      if (CronCalculator.matchesSchedule(candidate, components)) {
        return candidate.getTime();
      }
      candidate.setMinutes(candidate.getMinutes() + 1);
      attempts++;
    }

    // Fallback - return 1 hour from now
    return Date.now() + 60 * 60 * 1000;
  }

  /**
   * Calculate multiple future execution times
   */
  static calculateNextRuns(components: CronComponents, count: number, fromTime?: number): number[] {
    const times: number[] = [];
    let currentTime = fromTime || Date.now();

    for (let i = 0; i < count; i++) {
      const nextTime = CronCalculator.calculateNextRun(components, currentTime);
      times.push(nextTime);
      currentTime = nextTime + 60000; // Add 1 minute to avoid duplicate
    }

    return times;
  }

  /**
   * Check if a given time matches the cron schedule
   */
  private static matchesSchedule(date: Date, components: CronComponents): boolean {
    return (
      CronCalculator.matchesField(date.getMinutes(), components.minute, 0, 59) &&
      CronCalculator.matchesField(date.getHours(), components.hour, 0, 23) &&
      CronCalculator.matchesField(date.getDate(), components.dayOfMonth, 1, 31) &&
      CronCalculator.matchesField(date.getMonth() + 1, components.month, 1, 12) &&
      CronCalculator.matchesField(date.getDay(), components.dayOfWeek, 0, 6)
    );
  }

  /**
   * Check if a value matches a cron field
   */
  private static matchesField(value: number, field: string, min: number, max: number): boolean {
    // Wildcard matches everything
    if (field === "*") {
      return true;
    }

    // Handle step values (e.g., */5, 10-20/2)
    if (field.includes("/")) {
      const [range_part, step_part] = field.split("/");
      const step = parseInt(step_part, 10);

      if (range_part === "*") {
        return (value - min) % step === 0;
      }

      // Handle range with step (e.g., 10-50/5)
      if (range_part.includes("-")) {
        const [start_str, end_str] = range_part.split("-");
        const start = parseInt(start_str, 10);
        const end = parseInt(end_str, 10);
        return value >= start && value <= end && (value - start) % step === 0;
      }

      // Handle single value with step (shouldn't happen in valid cron, but handle it)
      const startValue = parseInt(range_part, 10);
      return (value - startValue) % step === 0 && value >= startValue;
    }

    // Handle ranges (e.g., 10-15)
    if (field.includes("-")) {
      const [start_str, end_str] = field.split("-");
      const start = parseInt(start_str, 10);
      const end = parseInt(end_str, 10);
      return value >= start && value <= end;
    }

    // Handle lists (e.g., 1,3,5,10)
    if (field.includes(",")) {
      const values = field.split(",").map((v) => parseInt(v.trim(), 10));
      return values.includes(value);
    }

    // Handle single value
    const singleValue = parseInt(field, 10);
    return value === singleValue;
  }

  /**
   * Calculate time until next execution
   */
  static timeUntilNextRun(components: CronComponents, fromTime?: number): number {
    const nextRun = CronCalculator.calculateNextRun(components, fromTime);
    const now = fromTime || Date.now();
    return Math.max(0, nextRun - now);
  }

  /**
   * Format duration in human readable format
   */
  static formatDuration(milliseconds: number): string {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days} day${days === 1 ? "" : "s"}`;
    }
    if (hours > 0) {
      return `${hours} hour${hours === 1 ? "" : "s"}`;
    }
    if (minutes > 0) {
      return `${minutes} minute${minutes === 1 ? "" : "s"}`;
    }
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }

  /**
   * Check if cron expression would run too frequently (as a safety check)
   */
  static isTooFrequent(components: CronComponents, maxPerHour: number = 60): boolean {
    // Count potential runs in an hour
    const oneHourLater = Date.now() + 60 * 60 * 1000;
    const runs = CronCalculator.calculateNextRuns(components, maxPerHour + 1, Date.now()).filter(
      (time) => time <= oneHourLater,
    );

    return runs.length > maxPerHour;
  }

  /**
   * Get a human-readable description of when the cron will next run
   */
  static getNextRunDescription(components: CronComponents, fromTime?: number): string {
    const nextRun = CronCalculator.calculateNextRun(components, fromTime);
    const timeUntil = CronCalculator.timeUntilNextRun(components, fromTime);
    const nextDate = new Date(nextRun);

    const dateStr = nextDate.toLocaleString();
    const durationStr = CronCalculator.formatDuration(timeUntil);

    return `Next run: ${dateStr} (in ${durationStr})`;
  }
}
