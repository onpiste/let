import type { ToolSet } from "ai";

import type { ApprovalMode } from "@runlet/shared";

import { browserTools, type BrowserCaller } from "../../browser-link/tools";
import type { ChatServices, TurnSetup } from "./chat-services";
import { artifactTools, assistantTools, NEEDS_APPROVAL } from "./tools";
import { mcpTools } from "./tools/mcp";

/** The tools a turn gets on top of the chat's own (`localTools`). */
export function turnTools({
  services,
  setup,
  browser,
  messenger,
  unattended,
  approvalMode,
  builtIn
}: {
  services: ChatServices;
  setup: TurnSetup;
  /** The user's own browser, while the extension is connected. */
  browser: BrowserCaller | null;
  messenger: boolean;
  /** Nobody can approve a tool: Telegram, or a scheduled task. */
  unattended: boolean;
  approvalMode: () => ApprovalMode;
  /** The names of the tools the turn already has. */
  builtIn: string[];
}): { tools: ToolSet; activeTools: string[] | undefined } {
  const tools = {
    ...assistantTools(services, setup),
    ...mcpTools(services, setup.mcp, { approvalMode, unattended }),
    // Telegram can't show an artifact, so it gets the file as well.
    ...artifactTools(
      messenger ? (artifact) => services.sendArtifact(artifact) : undefined
    ),
    ...(browser ? browserTools(browser, approvalMode) : {})
  };
  // Telegram has no approval buttons and a scheduled turn nobody to press
  // them, so those tools are withheld there.
  const activeTools = unattended
    ? [...builtIn, ...Object.keys(tools)].filter(
        (name) => !NEEDS_APPROVAL.has(name)
      )
    : undefined;
  return { tools, activeTools };
}
