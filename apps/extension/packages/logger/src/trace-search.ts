#!/usr/bin/env node
/**
 * trace-search — Search onpiste.log for all entries belonging to a given traceId.
 *
 * Usage:
 *   pnpm --filter @onpiste/logger trace <traceId>
 *
 * Reads the log file line by line, filters for [TRACE:<traceId>] entries, and
 * prints them in chronological order with coloured output.
 */
/** biome-ignore-all lint/suspicious/noConsole: Console logging is intentional for logger */

import { createReadStream, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
} as const;

// ─── argument parsing ─────────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
  console.log(`
${colors.bright}trace-search${colors.reset} — Search onpiste.log for a task traceId

${colors.cyan}Usage:${colors.reset}
  pnpm --filter @onpiste/logger trace <traceId> [logFile]

${colors.cyan}Arguments:${colors.reset}
  traceId   The task traceId (= taskId) to search for
  logFile   Optional path to log file (default: packages/logger/logs/onpiste.log)

${colors.cyan}Examples:${colors.reset}
  pnpm --filter @onpiste/logger trace abc-123-def-456
  pnpm --filter @onpiste/logger trace abc-123 ./logs/onpiste.log
`);
  process.exit(0);
}

const traceId = args[0];
const logFile = args[1] ?? resolve(__dirname, "..", "logs", "onpiste.log");

if (!existsSync(logFile)) {
  console.error(
    `${colors.red}Log file not found:${colors.reset} ${logFile}\n` +
      `Make sure the log server is running: ${colors.cyan}pnpm --filter @onpiste/logger dev${colors.reset}`,
  );
  process.exit(1);
}

// ─── log-level colouring ──────────────────────────────────────────────────────

function colorForLevel(level: string): string {
  switch (level.toUpperCase()) {
    case "ERROR":
      return colors.red;
    case "WARN":
    case "WARNING":
      return colors.yellow;
    case "INFO":
      return colors.green;
    case "DEBUG":
      return colors.cyan;
    default:
      return colors.reset;
  }
}

/**
 * Highlight the event type token (e.g. TASK_START, PLANNER_RESULT) in a log line.
 * Looks for the pattern [TRACE:<id>] <EVENT_TYPE> after the namespace section.
 */
function highlightEventType(line: string, traceMarker: string): string {
  return line.replace(
    new RegExp(`(${escapeRegex(traceMarker)})\\s+(\\S+)`),
    `${colors.magenta}$1${colors.reset} ${colors.bright}$2${colors.reset}`,
  );
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ─── search ───────────────────────────────────────────────────────────────────

const traceMarker = `[TRACE:${traceId}]`;
let matchCount = 0;

console.log(
  `\n${colors.bright}Searching for trace:${colors.reset} ${colors.cyan}${traceId}${colors.reset}`,
);
console.log(`${colors.dim}Log file: ${logFile}${colors.reset}\n`);
console.log(`${colors.dim}${"─".repeat(80)}${colors.reset}`);

const rl = createInterface({
  input: createReadStream(logFile, { encoding: "utf8" }),
  crlfDelay: Infinity,
});

rl.on("line", (line: string) => {
  if (!line.includes(traceMarker)) {
    return;
  }

  matchCount++;

  // Parse the standard log format: [timestamp] LEVEL   [namespace] message
  // e.g.: [2026-03-13T12:00:00.000Z] INFO    [PlannerAgent] [TRACE:...] PLANNER_RESULT {...}
  const headerMatch = line.match(/^\[([^\]]+)\]\s+(\S+)\s+\[([^\]]+)\]\s+(.*)$/);

  if (headerMatch) {
    const [, timestamp, level, namespace, rest] = headerMatch;
    const levelColor = colorForLevel(level);
    const levelStr = level.toUpperCase().padEnd(7);
    const highlighted = highlightEventType(rest, traceMarker);

    console.log(
      `${colors.dim}[${timestamp}]${colors.reset} ` +
        `${levelColor}${levelStr}${colors.reset} ` +
        `${colors.blue}[${namespace}]${colors.reset} ` +
        `${highlighted}`,
    );
  } else {
    // Fallback: print raw with minimal highlight
    console.log(line.replace(traceMarker, `${colors.magenta}${traceMarker}${colors.reset}`));
  }
});

rl.on("close", () => {
  console.log(`${colors.dim}${"─".repeat(80)}${colors.reset}`);
  if (matchCount === 0) {
    console.log(
      `\n${colors.yellow}No entries found for traceId:${colors.reset} ${colors.cyan}${traceId}${colors.reset}\n`,
    );
  } else {
    console.log(
      `\n${colors.green}${colors.bright}Found ${matchCount} log entries${colors.reset} for traceId ${colors.cyan}${traceId}${colors.reset}\n`,
    );
  }
});

rl.on("error", (err: Error) => {
  console.error(`${colors.red}Error reading log file:${colors.reset}`, err.message);
  process.exit(1);
});
