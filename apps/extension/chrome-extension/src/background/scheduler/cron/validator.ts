import type { CronParseResult } from "../types";
import { CronCalculator } from "./calculator";
import { CronParser } from "./parser";

/**
 * Validator for cron expressions with common patterns and safety checks
 * Includes performance optimizations with memoization
 */

// Memoization cache for validation results
interface ValidationCacheEntry {
  result: CronParseResult & { warnings?: string[]; suggestions?: string[] };
  timestamp: number;
}

const VALIDATION_CACHE_TTL = 300 * 1000; // 5 minutes cache TTL for validations
const MAX_VALIDATION_CACHE_SIZE = 50;

export interface CronPreset {
  name: string;
  expression: string;
  description: string;
  category: "common" | "hourly" | "daily" | "weekly" | "monthly";
}

export class CronValidator {
  private static validationCache = new Map<string, ValidationCacheEntry>();
  // Common cron presets for UI
  static readonly PRESETS: CronPreset[] = [
    // Common patterns
    {
      name: "Every minute",
      expression: "* * * * *",
      description: "Every minute",
      category: "common",
    },
    {
      name: "Every 5 minutes",
      expression: "*/5 * * * *",
      description: "Every 5 minutes",
      category: "common",
    },
    {
      name: "Every 15 minutes",
      expression: "*/15 * * * *",
      description: "Every 15 minutes",
      category: "common",
    },
    {
      name: "Every 30 minutes",
      expression: "*/30 * * * *",
      description: "Every 30 minutes",
      category: "common",
    },

    // Hourly patterns
    {
      name: "Every hour",
      expression: "0 * * * *",
      description: "At minute 0 of every hour",
      category: "hourly",
    },
    {
      name: "Every 2 hours",
      expression: "0 */2 * * *",
      description: "At minute 0 of every 2nd hour",
      category: "hourly",
    },
    {
      name: "Every 6 hours",
      expression: "0 */6 * * *",
      description: "At minute 0 of every 6th hour",
      category: "hourly",
    },
    {
      name: "Every 12 hours",
      expression: "0 */12 * * *",
      description: "At minute 0 of every 12th hour",
      category: "hourly",
    },

    // Daily patterns
    {
      name: "Daily at midnight",
      expression: "0 0 * * *",
      description: "Every day at 00:00",
      category: "daily",
    },
    {
      name: "Daily at 9 AM",
      expression: "0 9 * * *",
      description: "Every day at 09:00",
      category: "daily",
    },
    {
      name: "Daily at 6 PM",
      expression: "0 18 * * *",
      description: "Every day at 18:00",
      category: "daily",
    },
    {
      name: "Twice daily",
      expression: "0 9,18 * * *",
      description: "Every day at 09:00 and 18:00",
      category: "daily",
    },

    // Weekly patterns
    {
      name: "Weekly on Monday",
      expression: "0 9 * * 1",
      description: "Every Monday at 09:00",
      category: "weekly",
    },
    {
      name: "Weekdays only",
      expression: "0 9 * * 1-5",
      description: "Monday to Friday at 09:00",
      category: "weekly",
    },
    {
      name: "Weekends only",
      expression: "0 10 * * 0,6",
      description: "Saturday and Sunday at 10:00",
      category: "weekly",
    },

    // Monthly patterns
    {
      name: "Monthly on 1st",
      expression: "0 9 1 * *",
      description: "1st day of every month at 09:00",
      category: "monthly",
    },
    {
      name: "Monthly on 15th",
      expression: "0 9 15 * *",
      description: "15th day of every month at 09:00",
      category: "monthly",
    },
    {
      name: "Quarterly",
      expression: "0 9 1 */3 *",
      description: "1st day of every 3rd month at 09:00",
      category: "monthly",
    },
  ];

  /**
   * Validate a cron expression with additional safety checks
   * Uses memoization for better performance
   */
  static validate(
    cronExpression: string,
    options: {
      allowTooFrequent?: boolean;
      maxRunsPerHour?: number;
    } = {},
  ): CronParseResult & {
    warnings?: string[];
    suggestions?: string[];
  } {
    const cacheKey = `${cronExpression}-${JSON.stringify(options)}`;

    // Check cache first
    const cached = CronValidator.validationCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < VALIDATION_CACHE_TTL) {
      return cached.result;
    }

    const result = CronValidator.validateInternal(cronExpression, options);

    // Update cache (with size limit)
    if (CronValidator.validationCache.size >= MAX_VALIDATION_CACHE_SIZE) {
      CronValidator.clearOldValidationCache();
    }
    CronValidator.validationCache.set(cacheKey, { result, timestamp: Date.now() });

    return result;
  }

  /**
   * Internal validation method (actual logic)
   */
  private static validateInternal(
    cronExpression: string,
    options: {
      allowTooFrequent?: boolean;
      maxRunsPerHour?: number;
    } = {},
  ): CronParseResult & {
    warnings?: string[];
    suggestions?: string[];
  } {
    const parseResult = CronParser.parse(cronExpression);

    if (!parseResult.isValid || !parseResult.components) {
      return parseResult;
    }

    const warnings: string[] = [];
    const suggestions: string[] = [];

    // Check frequency
    const maxRunsPerHour = options.maxRunsPerHour || 60;
    if (
      !options.allowTooFrequent &&
      CronCalculator.isTooFrequent(parseResult.components, maxRunsPerHour)
    ) {
      warnings.push(
        `This schedule runs more than ${maxRunsPerHour} times per hour. Consider a less frequent schedule.`,
      );
    }

    // Check for common mistakes
    const { minute, hour, dayOfMonth, month, dayOfWeek } = parseResult.components;

    // Warn about very frequent runs
    if (minute === "*" && hour === "*") {
      warnings.push("This will run every minute. Make sure this is intentional.");
      suggestions.push("Consider using */5 * * * * for every 5 minutes instead.");
    }

    // Warn about potential day conflicts
    if (dayOfMonth !== "*" && dayOfWeek !== "*") {
      warnings.push(
        "Both day-of-month and day-of-week are specified. The job will run on both conditions (OR logic).",
      );
      suggestions.push("Use * for one of the day fields to avoid confusion.");
    }

    // Check for invalid date combinations
    if (dayOfMonth === "31" && month.includes("2")) {
      warnings.push("February 31st does not exist. This may not run as expected.");
    }

    if (dayOfMonth === "30" && month === "2") {
      warnings.push("February 30th does not exist. This may not run as expected.");
    }

    // Suggest more readable alternatives
    if (
      minute === "0" &&
      hour === "0" &&
      dayOfMonth === "*" &&
      month === "*" &&
      dayOfWeek === "*"
    ) {
      suggestions.push("This is a daily midnight run. Consider adding a description for clarity.");
    }

    return {
      ...parseResult,
      warnings: warnings.length > 0 ? warnings : undefined,
      suggestions: suggestions.length > 0 ? suggestions : undefined,
    };
  }

  /**
   * Find matching presets for a cron expression
   */
  static findMatchingPresets(cronExpression: string): CronPreset[] {
    const normalized = cronExpression.trim();
    return CronValidator.PRESETS.filter((preset) => preset.expression === normalized);
  }

  /**
   * Get preset by name
   */
  static getPreset(name: string): CronPreset | undefined {
    return CronValidator.PRESETS.find((preset) => preset.name === name);
  }

  /**
   * Get presets by category
   */
  static getPresetsByCategory(category: CronPreset["category"]): CronPreset[] {
    return CronValidator.PRESETS.filter((preset) => preset.category === category);
  }

  /**
   * Generate a user-friendly explanation of the cron expression
   */
  static explainCron(cronExpression: string): string {
    const parseResult = CronValidator.validate(cronExpression);

    if (!parseResult.isValid) {
      return `Invalid cron expression: ${parseResult.error}`;
    }

    let explanation = parseResult.humanReadable || "";

    // Add next run information
    if (parseResult.nextRun) {
      const nextDate = new Date(parseResult.nextRun);
      const timeUntil = CronCalculator.formatDuration(parseResult.nextRun - Date.now());
      explanation += `\n\nNext run: ${nextDate.toLocaleString()} (in ${timeUntil})`;
    }

    // Add warnings
    if (parseResult.warnings && parseResult.warnings.length > 0) {
      explanation += `\n\nWarnings:\n${parseResult.warnings.map((w) => `• ${w}`).join("\n")}`;
    }

    // Add suggestions
    if (parseResult.suggestions && parseResult.suggestions.length > 0) {
      explanation += `\n\nSuggestions:\n${parseResult.suggestions.map((s) => `• ${s}`).join("\n")}`;
    }

    return explanation;
  }

  /**
   * Check if cron expression is safe for production use
   */
  static isSafeForProduction(cronExpression: string): {
    isSafe: boolean;
    issues: string[];
  } {
    const parseResult = CronValidator.validate(cronExpression, { maxRunsPerHour: 12 });
    const issues: string[] = [];

    if (!parseResult.isValid) {
      issues.push(`Invalid expression: ${parseResult.error}`);
      return { isSafe: false, issues };
    }

    if (parseResult.warnings) {
      issues.push(...parseResult.warnings);
    }

    // Additional production safety checks
    if (parseResult.components) {
      const { minute, hour } = parseResult.components;

      // Discourage running every minute
      if (minute === "*" && hour === "*") {
        issues.push("Running every minute may impact performance.");
      }

      // Discourage very frequent runs
      if (minute.includes("/") && parseInt(minute.split("/")[1], 10) < 5) {
        issues.push("Running more than once every 5 minutes may impact performance.");
      }
    }

    return {
      isSafe: issues.length === 0,
      issues,
    };
  }

  /**
   * Clear old validation cache entries
   */
  private static clearOldValidationCache(): void {
    const now = Date.now();
    const cutoff = now - VALIDATION_CACHE_TTL;

    for (const [key, entry] of CronValidator.validationCache.entries()) {
      if (entry.timestamp < cutoff) {
        CronValidator.validationCache.delete(key);
      }
    }

    // If still too large, remove oldest entries
    if (CronValidator.validationCache.size >= MAX_VALIDATION_CACHE_SIZE) {
      const entries = Array.from(CronValidator.validationCache.entries()).sort(
        (a, b) => a[1].timestamp - b[1].timestamp,
      );
      const toRemove = Math.floor(MAX_VALIDATION_CACHE_SIZE * 0.3);

      for (let i = 0; i < toRemove && i < entries.length; i++) {
        CronValidator.validationCache.delete(entries[i][0]);
      }
    }
  }

  /**
   * Clear validation cache
   */
  static clearValidationCache(): void {
    CronValidator.validationCache.clear();
  }

  /**
   * Get validation cache statistics
   */
  static getValidationCacheStats(): {
    size: number;
    hitRate?: number;
  } {
    return {
      size: CronValidator.validationCache.size,
      // Hit rate tracking would require additional instrumentation
    };
  }
}
