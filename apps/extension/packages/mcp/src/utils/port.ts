import { execSync } from "node:child_process";
import net from "node:net";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("mcp:utils:port");

export async function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(true)); // Port is still in use
    server.once("listening", () => {
      server.close(() => resolve(false)); // Port is free
    });
    server.listen(port);
  });
}

export async function killProcessOnPort(port: number) {
  try {
    if (process.platform === "win32") {
      execSync(
        `FOR /F "tokens=5" %a in ('netstat -ano ^| findstr :${port}') do taskkill /F /PID %a`
      );
    } else {
      execSync(`lsof -ti:${port} | xargs kill -9`);
    }
    await logger.info(`Successfully killed process on port ${port}`);
  } catch (error) {
    await logger.error(`Failed to kill process on port ${port}`, error, {
      port
    });
  }
}
