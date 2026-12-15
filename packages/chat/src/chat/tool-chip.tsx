import { getToolApproval } from "@cloudflare/think/react";
import type { MCPServersState } from "agents";
import { getToolName, isToolUIPart, type UIMessage } from "ai";

import { ASK_USER_TOOL, type AskUserOutput } from "@cot/shared";

import { AskUserCard } from "./ask-user-card";
import { EmailDraft } from "./email-draft";

const TOOL_LABELS: Record<string, string> = {
  remember: "Saved to memory",
  forget: "Removed from memory",
  scheduleTask: "Reminder set",
  getScheduledTasks: "Checked reminders",
  cancelScheduledTask: "Reminder cancelled",
  runCommand: "Ran command",
  writeSandboxFile: "Wrote file",
  readSandboxFile: "Read file",
  browseWeb: "Opened web page",
  searchWeb: "Searched the web",
  deepResearch: "Started deep research",
  searchKnowledge: "Searched knowledge base",
  searchChats: "Searched earlier chats",
  readChat: "Read earlier chat",
  runCode: "Ran code",
  codeTask: "Coding agent",
  updateScheduledTask: "Task updated",
  pauseScheduledTask: "Task paused",
  resumeScheduledTask: "Task resumed",
  useSkill: "Used skill",
  sendEmail: "Email",
  listEmails: "Checked inbox",
  searchEmails: "Searched inbox",
  readEmail: "Read email"
};

/** "server · tool" for MCP tools, keyed by the AI SDK tool name. */
export function mcpToolLabels(state: MCPServersState) {
  const labels: Record<string, string> = {};
  for (const tool of state.tools) {
    const server = state.servers[tool.serverId]?.name ?? "MCP";
    labels[`tool_${tool.serverId.replace(/-/g, "")}_${tool.name}`] =
      `${server} · ${tool.name}`;
  }
  return labels;
}

export function ToolChip({
  part,
  labels,
  onApproval,
  onAnswer
}: {
  part: UIMessage["parts"][number];
  labels: Record<string, string>;
  onApproval: (id: string, approved: boolean) => void;
  /** Answers an askUser question; absent when it can't be answered now. */
  onAnswer?: (toolCallId: string, output: AskUserOutput) => void;
}) {
  if (!isToolUIPart(part)) return null;
  const name = getToolName(part);
  // A question is a card of its own, not a chip.
  if (name === ASK_USER_TOOL) {
    return (
      <AskUserCard
        input={part.input}
        output={part.state === "output-available" ? part.output : undefined}
        onAnswer={
          onAnswer && part.state === "input-available"
            ? (output) => onAnswer(part.toolCallId, output)
            : undefined
        }
      />
    );
  }
  const status =
    part.state === "output-available"
      ? "done"
      : part.state === "output-error"
        ? "failed"
        : "pending";
  const input = part.input as Record<string, unknown> | undefined;
  const detail =
    (input?.command as string) ||
    (input?.path as string) ||
    (input?.content as string) ||
    (input?.description as string) ||
    (input?.topic as string) ||
    (input?.query as string) ||
    (input?.url as string) ||
    "";
  const approval =
    part.state === "approval-requested" ? getToolApproval(part) : undefined;
  return (
    <div className="tool-chip-group">
      <div className="tool-chip">
        <span className={`dot ${status}`} />
        <span className="font-medium">
          {TOOL_LABELS[name] ?? labels[name] ?? name}
        </span>
        {detail && <span className="truncate opacity-70">· {detail}</span>}
      </div>
      {name === "sendEmail" && input && <EmailDraft input={input} />}
      {approval && (
        <div className="approval-actions">
          <button
            type="button"
            className="primary-btn"
            onClick={() => onApproval(approval.id, true)}
          >
            Approve
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => onApproval(approval.id, false)}
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}
