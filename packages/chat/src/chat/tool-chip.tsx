import { getToolApproval } from "@cloudflare/think/react";
import type { MCPServersState } from "agents";
import { getToolName, isToolUIPart, type UIMessage } from "ai";

import { ARTIFACT_TOOL, artifactOf } from "@cot/shared";

import { ArtifactCard } from "./artifact-card";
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
  readEmail: "Read email",
  [ARTIFACT_TOOL]: "Artifact"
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
  onApproval
}: {
  part: UIMessage["parts"][number];
  labels: Record<string, string>;
  onApproval: (id: string, approved: boolean) => void;
}) {
  if (!isToolUIPart(part)) return null;
  const name = getToolName(part);
  const status =
    part.state === "output-available"
      ? "done"
      : part.state === "output-error"
        ? "failed"
        : "pending";
  const input = part.input as Record<string, unknown> | undefined;
  // Once its input is whole, an artifact shows as itself, not as a chip.
  if (name === ARTIFACT_TOOL && part.state !== "output-error") {
    const artifact = artifactOf(input);
    if (artifact) {
      return <ArtifactCard id={part.toolCallId} artifact={artifact} />;
    }
  }
  const detail =
    (name === ARTIFACT_TOOL && (input?.title as string)) ||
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
