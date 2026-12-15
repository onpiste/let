import { getToolApproval } from "@cloudflare/think/react";
import type { MCPServersState } from "agents";
import { getToolName, isToolUIPart, type UIMessage } from "ai";

import { BROWSER_SCREENSHOT_TOOL, screenshotOf } from "@cot/shared";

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
  browserState: "Looked at your browser",
  browserReadPage: "Read browser tab",
  browserExtractTable: "Scraped table",
  [BROWSER_SCREENSHOT_TOOL]: "Browser screenshot",
  browserNavigate: "Opened page in browser",
  browserOpenTab: "Opened browser tab",
  browserSwitchTab: "Switched browser tab",
  browserClick: "Clicked in browser",
  browserType: "Typed in browser",
  browserPressKey: "Pressed keys in browser",
  browserScroll: "Scrolled browser",
  browserBack: "Went back in browser"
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
  const shot =
    name === BROWSER_SCREENSHOT_TOOL && part.state === "output-available"
      ? screenshotOf(part.output)
      : null;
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
      {shot && (
        <img
          className="tool-screenshot"
          src={`data:${shot.mediaType};base64,${shot.data}`}
          alt="Screenshot of the browser tab"
        />
      )}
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
