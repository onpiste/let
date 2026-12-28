import { getToolApproval } from "@cloudflare/think/react";
import type { MCPServersState } from "agents";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { useState } from "react";

import {
  ARTIFACT_TOOL,
  artifactOf,
  ASK_USER_TOOL,
  type AskUserOutput,
  BROWSER_SCREENSHOT_TOOL,
  screenshotOf
} from "@runlet/shared";

import { ChevronDown, ChevronRight } from "../components/icons";
import { ArtifactCard } from "./artifact-card";
import { AskUserCard } from "./ask-user-card";
import { EmailDraft } from "./email-draft";
import { commandOutput, ToolDetail } from "./tool-detail";

/** Tools whose detail is a path or command, set in monospace on the chip. */
const CODE_DETAIL = new Set([
  "runCommand",
  "writeSandboxFile",
  "readSandboxFile"
]);

const TOOL_LABELS: Record<string, string> = {
  remember: "Saved to memory",
  forget: "Removed from memory",
  updatePersona: "Updated persona",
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
  browserBack: "Went back in browser",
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
  onApproval,
  onAnswer
}: {
  part: UIMessage["parts"][number];
  labels: Record<string, string>;
  onApproval: (id: string, approved: boolean) => void;
  /** Answers an askUser question; absent when it can't be answered now. */
  onAnswer?: (toolCallId: string, output: AskUserOutput) => void;
}) {
  // Opened by the owner; a call that asks for approval starts open, so the
  // whole command is read before it runs.
  const [open, setOpen] = useState<boolean | undefined>(undefined);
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
  // Tool parts are typed per tool; these are the untyped shapes we read.
  const input = part.input as Record<string, unknown> | undefined;
  // Once its input is whole, an artifact shows as itself, not as a chip.
  if (name === ARTIFACT_TOOL && part.state !== "output-error") {
    const artifact = artifactOf(input);
    if (artifact) {
      return <ArtifactCard id={part.toolCallId} artifact={artifact} />;
    }
  }
  const output = part.state === "output-available" ? part.output : undefined;
  const exit = commandOutput(output)?.exitCode;
  const status =
    part.state === "output-error" ||
    part.state === "output-denied" ||
    (exit !== undefined && exit !== 0)
      ? "failed"
      : part.state === "output-available"
        ? "done"
        : "pending";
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
  const shot =
    name === BROWSER_SCREENSHOT_TOOL && part.state === "output-available"
      ? screenshotOf(part.output)
      : null;
  // The email draft already shows everything a sendEmail call holds, and
  // the image everything a screenshot does.
  const expandable = name !== "sendEmail" && name !== BROWSER_SCREENSHOT_TOOL;
  // A call that asked first stays open once approved, so its output shows.
  const shown =
    expandable && (open ?? ("approval" in part && part.approval !== undefined));
  const Chevron = shown ? ChevronDown : ChevronRight;
  return (
    <div className="tool-chip-group">
      <button
        type="button"
        className="tool-chip"
        aria-expanded={expandable ? shown : undefined}
        disabled={!expandable}
        onClick={() => setOpen(!shown)}
      >
        <span className={`dot ${status}`} />
        <span className="shrink-0 font-medium whitespace-nowrap">
          {TOOL_LABELS[name] ?? labels[name] ?? name}
        </span>
        {detail && (
          <span
            className={`truncate opacity-70 ${CODE_DETAIL.has(name) ? "tool-chip-code" : ""}`}
          >
            {detail}
          </span>
        )}
        {expandable && <Chevron size={12} />}
      </button>
      {shown && (
        <ToolDetail
          view={{
            name,
            input,
            output,
            errorText:
              part.state === "output-error" ? part.errorText : undefined,
            running:
              part.state === "input-available" ||
              part.state === "approval-responded"
          }}
        />
      )}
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
