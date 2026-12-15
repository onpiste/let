import type { ToolSet } from "ai";

import { ARTIFACT_TOOL, type ApprovalMode, type Skill } from "@cot/shared";

import { BROWSER_ACTION_TOOLS } from "../../../browser-link/tools";
import type { Sandbox } from "../../../tools/sandbox";
import { artifactTools } from "./artifacts";
import { chatTools, type ChatReader } from "./chats";
import { codeTools } from "./code";
import { emailTools, type InboxReader } from "./email";
import { knowledgeTools } from "./knowledge";
import type { MemoryWriter } from "./memory";
import { memoryTools } from "./memory";
import { reminderTools, type Reminders } from "./reminders";
import { researchTools } from "./research";
import { sandboxTools } from "./sandbox";
import { skillTools } from "./skills";
import { webTools, type WebAccess } from "./web";

/**
 * Tools that wait for the user to approve them in the chat. Telegram has no
 * approval buttons, so these are withheld from Telegram turns.
 */
export const NEEDS_APPROVAL = new Set([
  "sendEmail",
  "runCommand",
  "writeSandboxFile",
  "codeTask",
  ...BROWSER_ACTION_TOOLS
]);

/** Tools whose result only a screen shows, withheld from Telegram turns. */
export const NEEDS_SCREEN = new Set([ARTIFACT_TOOL]);

/** Tools a chat runs itself: stateless ones, the user's sandbox and documents. */
export function localTools({
  env,
  owner,
  sandbox,
  approvalMode
}: {
  env: Env;
  /** The assistant's name, whose knowledge base the chat searches. */
  owner: string;
  sandbox: DurableObjectStub<Sandbox>;
  approvalMode: () => ApprovalMode;
}): ToolSet {
  return {
    ...sandboxTools(sandbox, approvalMode),
    ...codeTools(env, sandbox, approvalMode),
    ...researchTools(env),
    ...knowledgeTools(env, owner),
    ...artifactTools()
  };
}

/** What the assistant does for its chats (see chat-services.ts). */
export type AssistantServices = MemoryWriter &
  ChatReader &
  Reminders &
  WebAccess &
  InboxReader;

/**
 * Tools whose state lives in the assistant (memory, reminders, saved chats,
 * Gemini limits, the inbox): each call goes back to it over RPC. The flags
 * come from the turn's setup, so a tool is only offered when it works.
 */
export function assistantTools(
  services: AssistantServices,
  setup: { skills: Skill[]; webSearch: boolean; email: boolean }
): ToolSet {
  return {
    ...memoryTools(services),
    ...chatTools(services),
    ...reminderTools(services),
    ...(setup.webSearch ? webTools(services) : {}),
    ...(setup.skills.length ? skillTools(setup.skills) : {}),
    ...(setup.email ? emailTools(services) : {})
  };
}
