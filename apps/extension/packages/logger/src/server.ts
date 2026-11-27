#!/usr/bin/env node
/** biome-ignore-all lint/suspicious/noConsole: Console logging is intentional for logger */

import { appendFile, mkdir, watch } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { LogEntry } from "./index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = process.env.LOG_SERVER_PORT || process.argv[2] || 19668;
const LOG_FILE = process.argv[3] || resolve(__dirname, "..", "logs", "onpiste.log");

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
} as const;

async function ensureLogDir(): Promise<void> {
  const logDir = dirname(LOG_FILE);
  try {
    await mkdir(logDir, { recursive: true });
  } catch (error: any) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }
}

function formatLogEntry(entry: LogEntry): string {
  const { timestamp, level, namespace, message } = entry;
  const levelUpper = level.toUpperCase().padEnd(7);
  return `[${timestamp}] ${levelUpper} [${namespace}] ${message}\n`;
}

function getColorForLevel(level: string): string {
  switch (level.toLowerCase()) {
    case "error":
      return colors.red;
    case "warn":
    case "warning":
      return colors.yellow;
    case "info":
      return colors.green;
    case "debug":
      return colors.cyan;
    default:
      return colors.reset;
  }
}

async function writeLogs(logs: LogEntry[]): Promise<void> {
  try {
    const entries = logs.map(formatLogEntry).join("");
    await appendFile(LOG_FILE, entries, "utf8");

    for (const log of logs) {
      const color = getColorForLevel(log.level);
      const levelStr = log.level.toUpperCase().padEnd(7);
      console.log(
        `${colors.dim}[${log.timestamp}]${colors.reset} ${color}${levelStr}${colors.reset} ${colors.bright}[${log.namespace}]${colors.reset} ${log.message}`,
      );
    }
  } catch (error) {
    console.error(`${colors.red}Failed to write logs:${colors.reset}`, error);
  }
}

async function handleRequest(req: any, res: any): Promise<void> {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "POST" || req.url !== "/logs") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  let body = "";
  req.on("data", (chunk: Buffer) => {
    body += chunk.toString();
  });

  req.on("end", async () => {
    try {
      const data = JSON.parse(body);
      const logs = data.logs || [];

      if (!Array.isArray(logs) || logs.length === 0) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid logs format" }));
        return;
      }

      await writeLogs(logs);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, count: logs.length }));
    } catch (error) {
      console.error(`${colors.red}Error processing logs:${colors.reset}`, error);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Internal server error" }));
    }
  });
}

async function watchLogFile(): Promise<void> {
  try {
    const watcher = watch(LOG_FILE);
    for await (const event of watcher) {
      if (event.eventType === "change") {
        console.log(`${colors.dim}[${new Date().toISOString()}] Log file updated${colors.reset}`);
      }
    }
  } catch (error: any) {
    if (error.code !== "ENOENT") {
      console.error(`${colors.red}Watch error:${colors.reset}`, error);
    }
  }
}

async function startServer(): Promise<void> {
  await ensureLogDir();

  const server = createServer(handleRequest);

  server.listen(Number(PORT), () => {
    console.log(`${colors.green}${colors.bright}✓ Log Server Started${colors.reset}`);
    console.log(`${colors.dim}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`);
    console.log(`  ${colors.cyan}Port:${colors.reset}     ${PORT}`);
    console.log(`  ${colors.cyan}Log File:${colors.reset} ${LOG_FILE}`);
    console.log(`  ${colors.cyan}Endpoint:${colors.reset} http://localhost:${PORT}/logs`);
    console.log(`${colors.dim}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}\n`);
    console.log(`${colors.yellow}Watching logs...${colors.reset}\n`);
  });

  watchLogFile();

  const shutdown = async () => {
    console.log(`\n${colors.yellow}Shutting down log server...${colors.reset}`);
    server.close(() => {
      console.log(`${colors.green}Log server stopped${colors.reset}`);
      process.exit(0);
    });
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch((error) => {
  console.error(`${colors.red}Failed to start server:${colors.reset}`, error);
  process.exit(1);
});
