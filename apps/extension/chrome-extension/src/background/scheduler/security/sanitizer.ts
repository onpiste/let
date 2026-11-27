import { createLogger } from "@onpiste/logger";
import type { CreateJobOptions, UpdateJobOptions } from "../types";

/**
 * Security utilities for scheduler input validation and sanitization
 */

const logger = createLogger("scheduler-security");

// Security constants
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_TASK_LENGTH = 5000;
const MAX_CRON_LENGTH = 50;

// Malicious patterns to check for
const DANGEROUS_PATTERNS_STRICT = [
  // Script injection patterns
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /javascript:/gi,
  /vbscript:/gi,
  /on\w+\s*=\s*["'][^"']*["']/gi,

  // File system patterns
  /\.\.\//g,
  /\/etc\/passwd/gi,
  /\/proc\//gi,
  /\\windows\\/gi,

  // Command injection patterns
  /[;&|`$(){}]/g,

  // SQL injection patterns (even though we're not using SQL directly)
  /'\s*(or|and)\s+/gi,
  /union\s+select/gi,
  /drop\s+table/gi,
];

// Task input is free-form natural language; keep only script-related checks.
const DANGEROUS_PATTERNS_TASK = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /javascript:/gi,
  /vbscript:/gi,
  /on\w+\s*=\s*["'][^"']*["']/gi,
];

// Safe cron expression pattern (5-field format)
const CRON_PATTERN = /^[*0-9,-/\s]+$/;
const _CRON_FIELD_PATTERN =
  /^(\*|[0-9]+(-[0-9]+)?(\/[0-9]+)?)(,(\*|[0-9]+(-[0-9]+)?(\/[0-9]+)?))*$/;

export class SchedulerSanitizer {
  /**
   * Sanitize and validate job creation options
   */
  static sanitizeCreateJobOptions(options: CreateJobOptions): CreateJobOptions {
    const sanitized: CreateJobOptions = {
      name: SchedulerSanitizer.sanitizeString(options.name, MAX_NAME_LENGTH, "Job name"),
      task: SchedulerSanitizer.sanitizeString(options.task, MAX_TASK_LENGTH, "Task"),
      cronExpression: SchedulerSanitizer.sanitizeCronExpression(options.cronExpression),
    };

    // Optional fields
    if (options.description) {
      sanitized.description = SchedulerSanitizer.sanitizeString(
        options.description,
        MAX_DESCRIPTION_LENGTH,
        "Description",
      );
    }

    if (options.tabId !== undefined) {
      sanitized.tabId = SchedulerSanitizer.sanitizeNumber(options.tabId, "Tab ID");
    }

    if (options.selectedTabIds) {
      sanitized.selectedTabIds = options.selectedTabIds
        .filter((id) => typeof id === "number" && id > 0)
        .slice(0, 10); // Limit to 10 tabs for security
    }

    if (options.sourceType) {
      sanitized.sourceType = SchedulerSanitizer.sanitizeSourceType(options.sourceType);
    }

    if (options.chatSessionId) {
      sanitized.chatSessionId = SchedulerSanitizer.sanitizeString(
        options.chatSessionId,
        100,
        "Chat session ID",
      );
    }

    if (options.originalMessages) {
      sanitized.originalMessages = SchedulerSanitizer.sanitizeMessages(options.originalMessages);
    }

    return sanitized;
  }

  /**
   * Sanitize and validate job update options
   */
  static sanitizeUpdateJobOptions(options: UpdateJobOptions): UpdateJobOptions {
    const sanitized: UpdateJobOptions = {};

    if (options.name !== undefined) {
      sanitized.name = SchedulerSanitizer.sanitizeString(options.name, MAX_NAME_LENGTH, "Job name");
    }

    if (options.description !== undefined) {
      sanitized.description = options.description
        ? SchedulerSanitizer.sanitizeString(
            options.description,
            MAX_DESCRIPTION_LENGTH,
            "Description",
          )
        : options.description;
    }

    if (options.task !== undefined) {
      sanitized.task = SchedulerSanitizer.sanitizeString(options.task, MAX_TASK_LENGTH, "Task");
    }

    if (options.cronExpression !== undefined) {
      sanitized.cronExpression = SchedulerSanitizer.sanitizeCronExpression(options.cronExpression);
    }

    if (options.isActive !== undefined) {
      sanitized.isActive = Boolean(options.isActive);
    }

    return sanitized;
  }

  /**
   * Sanitize string inputs
   */
  private static sanitizeString(input: string, maxLength: number, fieldName: string): string {
    if (typeof input !== "string") {
      throw new Error(`${fieldName} must be a string`);
    }

    // Check length
    if (input.length > maxLength) {
      throw new Error(`${fieldName} cannot exceed ${maxLength} characters`);
    }

    // Remove null bytes and control characters
    // Using String.fromCharCode to avoid control characters in regex
    const controlCharsPattern = new RegExp(
      `[${String.fromCharCode(0)}-${String.fromCharCode(31)}${String.fromCharCode(127)}-${String.fromCharCode(159)}]`,
      "g",
    );
    let sanitized = input.replace(controlCharsPattern, "");

    const patterns = fieldName === "Task" ? DANGEROUS_PATTERNS_TASK : DANGEROUS_PATTERNS_STRICT;

    // Check for dangerous patterns
    for (const pattern of patterns) {
      if (pattern.test(sanitized)) {
        logger.warn(`Potential security threat detected in ${fieldName}:`, sanitized);
        throw new Error(`${fieldName} contains potentially dangerous content`);
      }
    }

    // Trim whitespace
    sanitized = sanitized.trim();

    if (!sanitized && fieldName !== "Description") {
      throw new Error(`${fieldName} cannot be empty`);
    }

    return sanitized;
  }

  /**
   * Sanitize cron expression
   */
  private static sanitizeCronExpression(cronExpression: string): string {
    if (typeof cronExpression !== "string") {
      throw new Error("Cron expression must be a string");
    }

    if (cronExpression.length > MAX_CRON_LENGTH) {
      throw new Error(`Cron expression cannot exceed ${MAX_CRON_LENGTH} characters`);
    }

    const sanitized = cronExpression.trim();

    if (!sanitized) {
      throw new Error("Cron expression cannot be empty");
    }

    // Basic format check (5 fields separated by spaces)
    const fields = sanitized.split(/\s+/);
    if (fields.length !== 5) {
      throw new Error(
        "Cron expression must have exactly 5 fields (minute hour day month dayOfWeek)",
      );
    }

    // Check overall pattern
    if (!CRON_PATTERN.test(sanitized)) {
      throw new Error("Cron expression contains invalid characters");
    }

    // Validate each field
    const fieldNames = ["minute", "hour", "day", "month", "dayOfWeek"];
    const fieldRanges = [
      [0, 59], // minute
      [0, 23], // hour
      [1, 31], // day
      [1, 12], // month
      [0, 6], // dayOfWeek
    ];

    for (let i = 0; i < fields.length; i++) {
      if (!SchedulerSanitizer.validateCronField(fields[i], fieldRanges[i][0], fieldRanges[i][1])) {
        throw new Error(`Invalid ${fieldNames[i]} field in cron expression: ${fields[i]}`);
      }
    }

    return sanitized;
  }

  /**
   * Validate a single cron field
   */
  private static validateCronField(field: string, min: number, max: number): boolean {
    // Wildcard
    if (field === "*") {
      return true;
    }

    // Step values
    if (field.includes("/")) {
      const [range, step] = field.split("/");
      const stepNum = parseInt(step, 10);
      if (Number.isNaN(stepNum) || stepNum <= 0) {
        return false;
      }

      if (range === "*") {
        return true;
      }
      return SchedulerSanitizer.validateCronField(range, min, max);
    }

    // Ranges
    if (field.includes("-")) {
      const [start, end] = field.split("-");
      const startNum = parseInt(start, 10);
      const endNum = parseInt(end, 10);

      return (
        !Number.isNaN(startNum) &&
        !Number.isNaN(endNum) &&
        startNum >= min &&
        endNum <= max &&
        startNum <= endNum
      );
    }

    // Lists
    if (field.includes(",")) {
      const values = field.split(",");
      return values.every((val) => SchedulerSanitizer.validateCronField(val.trim(), min, max));
    }

    // Single value
    const num = parseInt(field, 10);
    return !Number.isNaN(num) && num >= min && num <= max;
  }

  /**
   * Sanitize number inputs
   */
  private static sanitizeNumber(input: any, fieldName: string): number {
    const num = Number(input);

    if (Number.isNaN(num) || !Number.isFinite(num)) {
      throw new Error(`${fieldName} must be a valid number`);
    }

    if (num < 0) {
      throw new Error(`${fieldName} must be non-negative`);
    }

    if (num > Number.MAX_SAFE_INTEGER) {
      throw new Error(`${fieldName} is too large`);
    }

    return Math.floor(num); // Ensure integer
  }

  /**
   * Sanitize source type
   */
  private static sanitizeSourceType(sourceType: any): "chat" | "manual" {
    if (sourceType !== "chat" && sourceType !== "manual") {
      throw new Error("Source type must be either 'chat' or 'manual'");
    }
    return sourceType;
  }

  /**
   * Sanitize chat messages
   */
  private static sanitizeMessages(messages: any[]): any[] {
    if (!Array.isArray(messages)) {
      throw new Error("Messages must be an array");
    }

    if (messages.length > 100) {
      throw new Error("Too many messages (maximum 100)");
    }

    return messages
      .slice(0, 50)
      .map((message, index) => {
        try {
          if (typeof message !== "object" || message === null) {
            throw new Error("Message must be an object");
          }

          const sanitized: any = {};

          if (message.content && typeof message.content === "string") {
            sanitized.content = SchedulerSanitizer.sanitizeString(
              message.content,
              2000,
              `Message ${index} content`,
            );
          }

          if (message.actor && typeof message.actor === "string") {
            sanitized.actor = SchedulerSanitizer.sanitizeString(
              message.actor,
              50,
              `Message ${index} actor`,
            );
          }

          if (message.timestamp && typeof message.timestamp === "number") {
            sanitized.timestamp = SchedulerSanitizer.sanitizeNumber(
              message.timestamp,
              `Message ${index} timestamp`,
            );
          }

          return sanitized;
        } catch (error) {
          logger.warn(`Skipping invalid message at index ${index}:`, error);
          return null;
        }
      })
      .filter(Boolean);
  }

  /**
   * Validate job ID
   */
  static validateJobId(jobId: string): string {
    if (typeof jobId !== "string") {
      throw new Error("Job ID must be a string");
    }

    const sanitized = jobId.trim();

    if (!sanitized) {
      throw new Error("Job ID cannot be empty");
    }

    if (sanitized.length > 50) {
      throw new Error("Job ID too long");
    }

    // Allow only alphanumeric characters, hyphens, and underscores
    if (!/^[a-zA-Z0-9_-]+$/.test(sanitized)) {
      throw new Error("Job ID contains invalid characters");
    }

    return sanitized;
  }

  /**
   * Validate request ID
   */
  static validateRequestId(requestId: string): string {
    if (typeof requestId !== "string") {
      throw new Error("Request ID must be a string");
    }

    const sanitized = requestId.trim();

    if (!sanitized) {
      throw new Error("Request ID cannot be empty");
    }

    if (sanitized.length > 100) {
      throw new Error("Request ID too long");
    }

    // Allow alphanumeric characters, hyphens, underscores, and periods
    if (!/^[a-zA-Z0-9_.-]+$/.test(sanitized)) {
      throw new Error("Request ID contains invalid characters");
    }

    return sanitized;
  }

  /**
   * Rate limiting check (simple implementation)
   */
  private static requestCounts = new Map<string, { count: number; resetTime: number }>();

  static checkRateLimit(
    identifier: string,
    maxRequests: number = 60,
    windowMs: number = 60000,
  ): boolean {
    const now = Date.now();
    const _windowStart = now - windowMs;

    // Clean up old entries periodically
    if (Math.random() < 0.1) {
      // 10% chance to cleanup
      for (const [key, data] of SchedulerSanitizer.requestCounts.entries()) {
        if (data.resetTime < now) {
          SchedulerSanitizer.requestCounts.delete(key);
        }
      }
    }

    let requestData = SchedulerSanitizer.requestCounts.get(identifier);

    if (!requestData || requestData.resetTime < now) {
      requestData = { count: 0, resetTime: now + windowMs };
      SchedulerSanitizer.requestCounts.set(identifier, requestData);
    }

    requestData.count++;

    if (requestData.count > maxRequests) {
      logger.warn(`Rate limit exceeded for ${identifier}:`, {
        count: requestData.count,
        limit: maxRequests,
      });
      return false;
    }

    return true;
  }

  /**
   * Clear rate limiting data (for testing)
   */
  static clearRateLimitData(): void {
    SchedulerSanitizer.requestCounts.clear();
  }
}
