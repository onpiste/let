import { DurableObject } from "cloudflare:workers";

import { log } from "../log/logger";
import { isTimeout } from "./timeout";

/** Output longer than this is cut so one command can't flood the context. */
const MAX_OUTPUT = 8000;

/** How much of a failed command's stderr the debug log keeps. */
const STDERR_LOG_CHARS = 500;

/**
 * Cloudflare's managed image (Node.js 24 on Debian Trixie slim). It needs no
 * Dockerfile or registry push, so deploys don't build anything.
 */
const IMAGE = "cloudflare/debian-trixie";

/** Destroy the container after this long without a command, so it isn't billed idle. */
const IDLE_MS = 2 * 60_000;

/**
 * Each script starts in /workspace (created on first use) and takes the
 * command or path as "$1", so nothing from the model is spliced into it.
 */
const IN_WORKSPACE = "mkdir -p /workspace && cd /workspace && ";

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function clip(text: string) {
  return text.length > MAX_OUTPUT
    ? `${text.slice(0, MAX_OUTPUT)}\n…(truncated, ${text.length} chars total)`
    : text;
}

/**
 * A Linux sandbox that belongs to one account. The Assistant reaches it over
 * RPC, so it has no access to the assistant's memory, settings or keys.
 * Container state (installed packages, files) is kept until the container
 * stops after IDLE_MS without a command, which is when /workspace is lost.
 */
export class Sandbox extends DurableObject<Env> {
  /** Tags lines with the owning account (`google:<sub>`), the DO's name. */
  private get log() {
    const user = this.ctx.id.name;
    return user ? log.with({ user }) : log;
  }

  private ensureRunning() {
    const container = this.ctx.container;
    if (!container) throw new Error("The sandbox container is not configured");
    if (!container.running) {
      container.start({
        image: IMAGE,
        // The image's default command is `node`, which would exit at once.
        entrypoint: ["sleep", "infinity"],
        enableInternet: true
      });
    }
    return container;
  }

  private async sh(
    script: string,
    arg: string,
    options: { stdin?: ReadableStream; timeoutMs?: number } = {}
  ): Promise<CommandResult> {
    const timeoutMs = options.timeoutMs ?? 60_000;
    try {
      const container = this.ensureRunning();
      await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
      const process = await container.exec(
        ["sh", "-c", IN_WORKSPACE + script, "sh", arg],
        { stdin: options.stdin, signal: AbortSignal.timeout(timeoutMs) }
      );
      const { exitCode, stdout, stderr } = await process.output();
      const decoder = new TextDecoder();
      return {
        exitCode,
        stdout: decoder.decode(stdout),
        stderr: decoder.decode(stderr)
      };
    } catch (error) {
      // A slow command is the model's problem, not an outage; anything else
      // (container won't start, exec or RPC broke) is ours to look at.
      if (isTimeout(error)) {
        this.log.warn("sandbox", "Command timed out", { timeoutMs });
      } else {
        this.log.error("sandbox", "Container command failed", error);
      }
      throw error;
    }
  }

  override async alarm() {
    const container = this.ctx.container;
    if (!container?.running) return;
    try {
      await container.destroy();
    } catch (error) {
      // Rethrown so the alarm retries: a container left running is billed.
      this.log.error("sandbox", "Stopping the idle container failed", error);
      throw error;
    }
  }

  async runCommand(
    command: string,
    timeoutMs = 60_000
  ): Promise<CommandResult> {
    const result = await this.sh('eval "$1"', command, { timeoutMs });
    // Developer mode only; no command or stdout: they are chat content.
    if (result.exitCode !== 0) {
      this.log.info("sandbox", "Command exited non-zero", {
        exitCode: result.exitCode,
        stderrChars: result.stderr.length
      });
      // The start of stderr says why it failed. It can hold chat content, so
      // it goes to debug only, never info and above.
      this.log.debug("sandbox", "Command stderr", {
        exitCode: result.exitCode,
        stderr: result.stderr.slice(0, STDERR_LOG_CHARS)
      });
    }
    return {
      exitCode: result.exitCode,
      stdout: clip(result.stdout),
      stderr: clip(result.stderr)
    };
  }

  async writeFile(path: string, content: string) {
    const result = await this.sh(
      'mkdir -p -- "$(dirname -- "$1")" && cat > "$1"',
      path,
      { stdin: new Blob([content]).stream() }
    );
    if (result.exitCode !== 0) {
      this.log.warn("sandbox", "Writing a file failed", {
        exitCode: result.exitCode
      });
      throw new Error(result.stderr.trim() || `Could not write ${path}`);
    }
    return `Wrote ${content.length} characters to ${path}.`;
  }

  async readFile(path: string) {
    const result = await this.sh('cat -- "$1"', path);
    if (result.exitCode !== 0) {
      this.log.warn("sandbox", "Reading a file failed", {
        exitCode: result.exitCode
      });
      throw new Error(result.stderr.trim() || `Could not read ${path}`);
    }
    return clip(result.stdout);
  }
}
