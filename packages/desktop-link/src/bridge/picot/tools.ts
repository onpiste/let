import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";

import { resolveInRoots } from "../paths";
import { defineTool, type ToolContext } from "../tools/define";
import { failure, text } from "../tools/result";
import type { PicotClient, SessionRead } from "./client";
import { formatTranscript, lastReply } from "./transcript";

const POLL_MS = 5000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new Error("Cancelled."));
      },
      { once: true }
    );
  });

function describe(read: SessionRead): string {
  const status = read.isStreaming ? "working" : "idle (waiting for input)";
  const header = [
    `Session ${read.instanceId}${read.name ? ` "${read.name}"` : ""} in ${read.projectPath ?? "?"}: ${status}.`,
    `${read.messageCount ?? read.messages.length} messages; the latest:`
  ];
  return [...header, formatTranscript(read.messages) || "(none yet)"].join(
    "\n"
  );
}

/** Polls until the session's turn ends, logging so the tunnel stays open. */
async function waitForIdle(
  client: PicotClient,
  id: string,
  timeoutMs: number,
  extra: ServerContext
): Promise<SessionRead> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- polling is sequential
    const read = await client.read(id, 30);
    if (!read.isStreaming || Date.now() >= deadline) return read;
    void extra.mcpReq.log("info", "Picot is working").catch(() => {});
    // oxlint-disable-next-line no-await-in-loop -- polling is sequential
    await sleep(POLL_MS, extra.mcpReq.signal);
  }
}

/**
 * Tools that drive Picot, the desktop app the user runs the Pi coding agent
 * in. Sessions started here open in a Picot window, so the user sees them on
 * the computer too.
 */
export function registerPicotTools(
  server: McpServer,
  ctx: ToolContext,
  client: PicotClient
) {
  const { policy } = ctx;

  defineTool(
    server,
    ctx,
    "picot_overview",
    "List the Pi coding sessions running in Picot on the user's computer (with their ids and whether they are working) and the user's recent Picot projects.",
    z.object({}),
    async () => {
      try {
        const { live, projects } = await client.overview();
        const sessions = live.length
          ? live.map(
              (s) =>
                `- ${s.instanceId}: ${s.projectPath ?? "?"}${s.name ? ` "${s.name}"` : ""}, ${s.isStreaming ? "working" : "idle"}`
            )
          : ["(no sessions running)"];
        const recent = projects.map((p) => `- ${p.name}: ${p.path}`);
        return text(
          [
            "Running sessions:",
            ...sessions,
            "",
            "Recent projects:",
            ...(recent.length ? recent : ["(none)"])
          ].join("\n")
        );
      } catch (error) {
        return failure(error);
      }
    }
  );

  defineTool(
    server,
    ctx,
    "picot_start_task",
    "Start a new Pi coding session in Picot on the user's computer, in a project folder, and give it a task. It opens in a Picot window. The agent cannot see this chat, so describe the task completely. Returns the session id; set wait to get its answer, or follow up with picot_read_session.",
    z.object({
      projectPath: z.string().describe("Absolute path of the project folder"),
      prompt: z.string().describe("A self-contained task description"),
      wait: z
        .boolean()
        .default(false)
        .describe("Wait for the agent to finish its turn and return its reply"),
      timeoutMinutes: z.number().int().min(1).max(30).default(10)
    }),
    async ({ projectPath, prompt, wait, timeoutMinutes }, extra) => {
      try {
        const dir = await resolveInRoots(policy.roots, projectPath);
        const { instanceId } = await client.startTask(dir, prompt);
        if (!wait) {
          return text(
            `Started session ${instanceId} in ${dir}. It is working in Picot; check on it with picot_read_session.`
          );
        }
        const read = await waitForIdle(
          client,
          instanceId,
          timeoutMinutes * 60_000,
          extra
        );
        return text(
          read.isStreaming
            ? `Session ${instanceId} is still working after ${timeoutMinutes} minutes.\n${describe(read)}`
            : `Session ${instanceId} finished its turn. Reply:\n${lastReply(read.messages) ?? "(no text reply)"}`
        );
      } catch (error) {
        return failure(error);
      }
    }
  );

  defineTool(
    server,
    ctx,
    "picot_read_session",
    "Read a running Picot session: whether it is still working, and its latest messages and tool calls. Set wait to block until the current turn ends.",
    z.object({
      sessionId: z
        .string()
        .describe("The id from picot_overview or picot_start_task"),
      messages: z.number().int().min(1).max(50).default(12),
      wait: z.boolean().default(false),
      timeoutMinutes: z.number().int().min(1).max(30).default(10)
    }),
    async ({ sessionId, messages, wait, timeoutMinutes }, extra) => {
      try {
        const read = wait
          ? await waitForIdle(client, sessionId, timeoutMinutes * 60_000, extra)
          : await client.read(sessionId, messages);
        return text(
          describe({ ...read, messages: read.messages.slice(-messages) })
        );
      } catch (error) {
        return failure(error);
      }
    }
  );

  defineTool(
    server,
    ctx,
    "picot_send_message",
    "Send a message to a running Picot session: a new instruction when it is idle, or one queued for after its current turn while it works.",
    z.object({
      sessionId: z.string(),
      message: z.string()
    }),
    async ({ sessionId, message }) => {
      try {
        const { queued } = await client.send(sessionId, message);
        return text(
          queued
            ? "Queued: the agent reads it when its current turn ends."
            : "Sent: the agent is working on it."
        );
      } catch (error) {
        return failure(error);
      }
    }
  );

  defineTool(
    server,
    ctx,
    "picot_stop_session",
    "Stop what a Picot session is doing right now (like pressing Stop in Picot). The session stays open.",
    z.object({ sessionId: z.string() }),
    async ({ sessionId }) => {
      try {
        await client.abort(sessionId);
        return text(`Stopped session ${sessionId}.`);
      } catch (error) {
        return failure(error);
      }
    }
  );
}
