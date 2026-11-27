/**
 * Lightweight logger for Chrome Extension
 * Supports both console output and optional remote logging
 */
/** biome-ignore-all lint/suspicious/noConsole: Console logging is intentional for logger */

interface Logger {
  debug: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warning: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
  // group: (label: string) => void;
  // groupEnd: () => void;
}

interface LogEntry {
  timestamp: string;
  level: string;
  namespace: string;
  message: string;
  args?: unknown[];
}

interface LoggerConfig {
  enableRemoteLogging?: boolean;
  remoteUrl?: string;
  batchSize?: number;
  flushInterval?: number;
}
declare const __DEV__: boolean | undefined;
function detectIsDev(): boolean {
  if (typeof __DEV__ === "boolean") {
    return __DEV__;
  }

  if (typeof process !== "undefined" && process.env) {
    return process.env.__DEV__ === "true" || process.env.NODE_ENV === "development";
  }

  return false;
}

const isDev = detectIsDev();

// Global config
let globalConfig: LoggerConfig = {
  enableRemoteLogging: isDev,
  remoteUrl: "http://localhost:19668/logs",
  batchSize: 10,
  flushInterval: 1000,
};

// Log queue and flush timer
let logQueue: LogEntry[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Configure the logger globally
 */
export function configureLogger(config: Partial<LoggerConfig>): void {
  globalConfig = { ...globalConfig, ...config };

  // Restart flush timer if interval changed
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }

  if (
    globalConfig.enableRemoteLogging &&
    globalConfig.flushInterval &&
    globalConfig.flushInterval > 0
  ) {
    flushTimer = setInterval(() => {
      flushLogs();
    }, globalConfig.flushInterval);
  }
}

/**
 * Send logs to remote server
 */
async function sendLogsToServer(logs: LogEntry[]): Promise<void> {
  if (!globalConfig.enableRemoteLogging || logs.length === 0) {
    return;
  }

  try {
    await fetch(globalConfig.remoteUrl!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ logs }),
      // Don't wait too long - fail fast to avoid blocking
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
    });
  } catch (error) {
    // Silently fail - don't log errors about logging to avoid infinite loops
    // In development, you might see this in the network tab
    console.error("Failed to send logs to server:", error);
  }
}

/**
 * Flush queued logs to server
 */
function flushLogs(): void {
  if (logQueue.length === 0) {
    return;
  }

  const logsToSend = [...logQueue];
  logQueue = [];

  // Send asynchronously without blocking
  sendLogsToServer(logsToSend);
}

/**
 * Add log to queue and flush if needed
 */
function queueLog(entry: LogEntry): void {
  if (!globalConfig.enableRemoteLogging) {
    return;
  }

  logQueue.push(entry);

  // Flush immediately if batch size reached
  if (logQueue.length >= (globalConfig.batchSize || 10)) {
    flushLogs();
  }
}

/**
 * Format arguments for logging
 */
function formatArgs(args: unknown[]): string {
  return args
    .map((arg) => {
      if (typeof arg === "string") {
        return arg;
      }
      if (arg instanceof Error) {
        return `${arg.name}: ${arg.message}`;
      }
      try {
        return JSON.stringify(arg);
      } catch {
        return String(arg);
      }
    })
    .join(" ");
}

/**
 * Create a logger instance with the specified namespace
 */
export function createLogger(namespace: string): Logger {
  const prefix = `[${namespace}]`;

  // Bind console methods directly to preserve call stack and show correct line numbers
  const boundDebug = console.debug.bind(console, prefix);
  const boundInfo = console.info.bind(console, prefix);
  const boundWarn = console.warn.bind(console, prefix);
  const boundError = console.error.bind(console, prefix);
  // const boundGroup = console.group.bind(console);
  // const boundGroupEnd = console.groupEnd.bind(console);

  // Helper to log and optionally send to remote
  const logAndQueue = (
    level: string,
    consoleMethod: (...args: unknown[]) => void,
    args: unknown[],
  ) => {
    // Always log to console first
    consoleMethod(...args);

    // Queue for remote logging
    if (globalConfig.enableRemoteLogging) {
      const entry: LogEntry = {
        timestamp: new Date().toISOString(),
        level,
        namespace,
        message: formatArgs(args),
        args: args.map((arg) => {
          // Serialize args for JSON transport
          if (arg instanceof Error) {
            return {
              name: arg.name,
              message: arg.message,
              stack: arg.stack,
            };
          }
          return arg;
        }),
      };
      queueLog(entry);
    }
  };

  return {
    debug: isDev ? (...args: unknown[]) => logAndQueue("debug", boundDebug, args) : () => {},
    info: (...args: unknown[]) => logAndQueue("info", boundInfo, args),
    warning: (...args: unknown[]) => logAndQueue("warning", boundWarn, args),
    warn: (...args: unknown[]) => logAndQueue("warn", boundWarn, args),
    error: (...args: unknown[]) => logAndQueue("error", boundError, args),
    // group: (label: string) => boundGroup(`${prefix} ${label}`),
    // groupEnd: boundGroupEnd,
  };
}

/**
 * Manually flush all pending logs
 */
export function flushLogger(): void {
  flushLogs();
}

/**
 * Cleanup logger (call before app shutdown)
 */
export function cleanupLogger(): void {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  flushLogs();
}

export type { LogEntry, Logger, LoggerConfig };
