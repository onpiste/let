import type { ToolSet } from "ai";

import { ASK_USER_TOOL, type ApprovalMode, type Skill } from "@runlet/shared";

import { BROWSER_ACTION_TOOLS } from "../../../browser-link/tools";
import type { Sandbox } from "../../../tools/sandbox";
import { askUserTools } from "./ask-user";
import { chatTools, type ChatReader } from "./chats";
import { codeTools } from "./code";
export { artifactTools } from "./artifacts";
import { emailTools, type InboxReader } from "./email";
import { feedTools, type FeedTopics } from "./feed";
import { knowledgeTools } from "./knowledge";
import type { MemoryWriter } from "./memory";
import { memoryTools } from "./memory";
import { personaTools, type PersonaWriter } from "./persona";
import { reminderTools, type Reminders } from "./reminders";
import { researchTools } from "./research";
import { sandboxTools } from "./sandbox";
import { skillTools } from "./skills";
import { deepResearchTools, searchTools, type WebAccess } from "./web";

/**
 * Tools that wait for the user to approve or answer them in the chat.
 * Telegram has no buttons for them, so these are withheld from Telegram turns.
 */
export const NEEDS_APPROVAL = new Set([
  ASK_USER_TOOL,
  "sendEmail",
  "runCommand",
  "writeSandboxFile",
  "codeTask",
  "updatePersona",
  ...BROWSER_ACTION_TOOLS
]);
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
    ...askUserTools(),
    ...knowledgeTools(env, owner)
  };
}

/** What the assistant does for its chats (see chat-services.ts). */
export type AssistantServices = MemoryWriter &
  PersonaWriter &
  ChatReader &
  Reminders &
  WebAccess &
  FeedTopics &
  InboxReader;

/**
 * Tools whose state lives in the assistant (memory, reminders, saved chats,
 * web limits, the inbox): each call goes back to it over RPC. The flags
 * come from the turn's setup, so a tool is only offered when it works.
 */
export function assistantTools(
  services: AssistantServices,
  setup: {
    skills: Skill[];
    webSearch: boolean;
    deepResearch: boolean;
    email: boolean;
  }
): ToolSet {
  return {
    ...memoryTools(services),
    ...personaTools(services),
    ...chatTools(services),
    ...reminderTools(services),
    ...feedTools(services),
    ...(setup.webSearch ? searchTools(services) : {}),
    ...(setup.deepResearch ? deepResearchTools(services) : {}),
    ...(setup.skills.length ? skillTools(setup.skills) : {}),
    ...(setup.email ? emailTools(services) : {})
  };
}
