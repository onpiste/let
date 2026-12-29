import type { MCPServersState } from "agents";

import { ARTIFACT_TOOL, BROWSER_SCREENSHOT_TOOL } from "@cot/shared";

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

/** What a tool call did, in a few words. */
export function toolTitle(name: string, labels: Record<string, string>) {
  return TOOL_LABELS[name] ?? labels[name] ?? name;
}

const DETAIL_KEYS = [
  "command",
  "path",
  "content",
  "description",
  "topic",
  "query",
  "url"
];

/** The first argument worth showing beside a tool's title. */
export function toolDetail(
  name: string,
  input: Record<string, unknown> | undefined
) {
  const keys = name === ARTIFACT_TOOL ? ["title", ...DETAIL_KEYS] : DETAIL_KEYS;
  for (const key of keys) {
    const value = input?.[key];
    if (typeof value === "string" && value) return value;
  }
  return "";
}
