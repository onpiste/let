import type { CronComponents, CronParseResult } from "../types";

/**
 * Cron expression parser for standard 5-field format: minute hour day month dayOfWeek
 * Examples:
 * - "0 9 * * 1" - Every Monday at 9:00 AM
 * - "0/15 * * * *" - Every 15 minutes
 * - "30 2 1 * *" - Every month on the 1st at 2:30 AM
 */

const CRON_FIELD_RANGES = {
  minute: { min: 0, max: 59 },
  hour: { min: 0, max: 23 },
  dayOfMonth: { min: 1, max: 31 },
  month: { min: 1, max: 12 },
  dayOfWeek: { min: 0, max: 6 }, // 0 = Sunday
} as const;

const MONTH_NAMES = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const DAY_NAMES = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

export class CronParser {
  static parse(cronExpression: string): CronParseResult {
    try {
      const normalized = cronExpression.trim().toLowerCase();
      const fields = normalized.split(/\s+/);

      if (fields.length !== 5) {
        return {
          isValid: false,
          error: "Cron expression must have exactly 5 fields (minute hour day month dayOfWeek)",
        };
      }

      const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;

      // Validate each field
      const minuteValidation = CronParser.validateField(minute, "minute");
      if (!minuteValidation.isValid) {
        return { isValid: false, error: `Invalid minute field: ${minuteValidation.error}` };
      }

      const hourValidation = CronParser.validateField(hour, "hour");
      if (!hourValidation.isValid) {
        return { isValid: false, error: `Invalid hour field: ${hourValidation.error}` };
      }

      const dayValidation = CronParser.validateField(dayOfMonth, "dayOfMonth");
      if (!dayValidation.isValid) {
        return { isValid: false, error: `Invalid day field: ${dayValidation.error}` };
      }

      const monthValidation = CronParser.validateField(month, "month");
      if (!monthValidation.isValid) {
        return { isValid: false, error: `Invalid month field: ${monthValidation.error}` };
      }

      const dayOfWeekValidation = CronParser.validateField(dayOfWeek, "dayOfWeek");
      if (!dayOfWeekValidation.isValid) {
        return { isValid: false, error: `Invalid dayOfWeek field: ${dayOfWeekValidation.error}` };
      }

      const components: CronComponents = {
        minute,
        hour,
        dayOfMonth,
        month,
        dayOfWeek,
      };

      const nextRun = CronParser.calculateNextRun(components);
      const humanReadable = CronParser.generateHumanReadable(components);

      return {
        isValid: true,
        components,
        nextRun,
        humanReadable,
      };
    } catch (error) {
      return {
        isValid: false,
        error: `Parse error: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  private static validateField(
    field: string,
    type: keyof typeof CRON_FIELD_RANGES,
  ): { isValid: boolean; error?: string } {
    const _range = CRON_FIELD_RANGES[type];

    // Handle wildcard
    if (field === "*") {
      return { isValid: true };
    }

    // Handle step values (e.g., */5, 2-10/2)
    if (field.includes("/")) {
      const [range_part, step_part] = field.split("/");
      const step = parseInt(step_part, 10);

      if (Number.isNaN(step) || step <= 0) {
        return { isValid: false, error: "Invalid step value" };
      }

      if (range_part === "*") {
        return { isValid: true };
      }

      // Validate range part
      return CronParser.validateRangeOrValue(range_part, type);
    }

    // Handle ranges (e.g., 1-5)
    if (field.includes("-")) {
      return CronParser.validateRangeOrValue(field, type);
    }

    // Handle lists (e.g., 1,3,5)
    if (field.includes(",")) {
      const values = field.split(",");
      for (const value of values) {
        const validation = CronParser.validateSingleValue(value.trim(), type);
        if (!validation.isValid) {
          return validation;
        }
      }
      return { isValid: true };
    }

    // Handle single value
    return CronParser.validateSingleValue(field, type);
  }

  private static validateRangeOrValue(
    field: string,
    type: keyof typeof CRON_FIELD_RANGES,
  ): { isValid: boolean; error?: string } {
    if (field.includes("-")) {
      const [start_str, end_str] = field.split("-");
      const start = CronParser.parseNamedValue(start_str.trim(), type);
      const end = CronParser.parseNamedValue(end_str.trim(), type);

      if (start === null || end === null) {
        return { isValid: false, error: "Invalid range values" };
      }

      const range = CRON_FIELD_RANGES[type];
      if (start < range.min || start > range.max || end < range.min || end > range.max) {
        return { isValid: false, error: `Values must be between ${range.min} and ${range.max}` };
      }

      if (start > end) {
        return { isValid: false, error: "Range start must be less than or equal to end" };
      }

      return { isValid: true };
    }

    return CronParser.validateSingleValue(field, type);
  }

  private static validateSingleValue(
    value: string,
    type: keyof typeof CRON_FIELD_RANGES,
  ): { isValid: boolean; error?: string } {
    const parsed = CronParser.parseNamedValue(value, type);
    if (parsed === null) {
      return { isValid: false, error: "Invalid value" };
    }

    const range = CRON_FIELD_RANGES[type];
    if (parsed < range.min || parsed > range.max) {
      return { isValid: false, error: `Value must be between ${range.min} and ${range.max}` };
    }

    return { isValid: true };
  }

  private static parseNamedValue(
    value: string,
    type: keyof typeof CRON_FIELD_RANGES,
  ): number | null {
    // Handle numeric values
    const num = parseInt(value, 10);
    if (!Number.isNaN(num)) {
      return num;
    }

    // Handle named values
    if (type === "month") {
      const monthName = value.toLowerCase().substring(0, 3) as keyof typeof MONTH_NAMES;
      return MONTH_NAMES[monthName] || null;
    }

    if (type === "dayOfWeek") {
      const dayName = value.toLowerCase().substring(0, 3) as keyof typeof DAY_NAMES;
      return DAY_NAMES[dayName] !== undefined ? DAY_NAMES[dayName] : null;
    }

    return null;
  }

  private static calculateNextRun(components: CronComponents): number {
    const now = new Date();
    const nextRun = new Date(now);

    // Set seconds and milliseconds to 0
    nextRun.setSeconds(0, 0);

    // Calculate next run time based on cron components
    // This is a simplified implementation - production code might use a more robust library
    const minute = CronParser.getNextValue(components.minute, now.getMinutes(), 0, 59);
    const hour = CronParser.getNextValue(components.hour, now.getHours(), 0, 23);

    nextRun.setMinutes(minute);
    nextRun.setHours(hour);

    // If the calculated time is in the past, move to next occurrence
    if (nextRun <= now) {
      if (components.minute === "*" && components.hour === "*") {
        // Every minute
        nextRun.setMinutes(now.getMinutes() + 1);
      } else if (components.minute !== "*" && components.hour === "*") {
        // Specific minute every hour
        nextRun.setHours(now.getHours() + 1);
      } else {
        // Specific time - move to next day
        nextRun.setDate(nextRun.getDate() + 1);
      }
    }

    return nextRun.getTime();
  }

  private static getNextValue(
    cronField: string,
    currentValue: number,
    min: number,
    max: number,
  ): number {
    if (cronField === "*") {
      return currentValue;
    }

    if (cronField.includes("/")) {
      const [, step] = cronField.split("/");
      const stepNum = parseInt(step, 10);
      return Math.ceil(currentValue / stepNum) * stepNum;
    }

    if (cronField.includes(",")) {
      const values = cronField
        .split(",")
        .map((v) => parseInt(v.trim(), 10))
        .filter((v) => !Number.isNaN(v));
      const next = values.find((v) => v > currentValue);
      return next !== undefined ? next : values[0];
    }

    const singleValue = parseInt(cronField, 10);
    return Number.isNaN(singleValue) ? currentValue : singleValue;
  }

  private static generateHumanReadable(components: CronComponents): string {
    const parts: string[] = [];

    // Handle frequency
    if (components.minute === "*" && components.hour === "*") {
      parts.push("Every minute");
    } else if (components.minute.includes("/")) {
      const step = components.minute.split("/")[1];
      parts.push(`Every ${step} minute${step === "1" ? "" : "s"}`);
    } else if (components.minute !== "*" && components.hour === "*") {
      parts.push(`At minute ${components.minute} of every hour`);
    } else {
      const minute = components.minute === "*" ? "0" : components.minute;
      const hour = components.hour === "*" ? "0" : components.hour;
      parts.push(`At ${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`);
    }

    // Handle day constraints
    if (components.dayOfMonth !== "*") {
      parts.push(`on day ${components.dayOfMonth} of the month`);
    }

    if (components.month !== "*") {
      const monthNum = parseInt(components.month, 10);
      const monthName = Object.keys(MONTH_NAMES)[monthNum - 1] || components.month;
      parts.push(`in ${monthName}`);
    }

    if (components.dayOfWeek !== "*") {
      const dayNum = parseInt(components.dayOfWeek, 10);
      const dayName = Object.keys(DAY_NAMES)[dayNum] || components.dayOfWeek;
      parts.push(`on ${dayName}`);
    }

    return parts.join(" ");
  }
}
