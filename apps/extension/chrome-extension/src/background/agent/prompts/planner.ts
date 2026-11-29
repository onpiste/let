/**
 * Planner agent prompt
 *
 * This version uses native message types instead of LangChain.
 */

import type { AgentContext } from "@src/background/agent/types";

import {
  createHumanMessage,
  createSystemMessage,
  type HumanMessage,
  type SystemMessage
} from "../messages/types";
import { BasePrompt } from "./base";
import { plannerSystemPromptTemplate } from "./templates/planner";

export class PlannerPrompt extends BasePrompt {
  getSystemMessage(): SystemMessage {
    return createSystemMessage(plannerSystemPromptTemplate);
  }

  async getUserMessage(_context: AgentContext): Promise<HumanMessage> {
    return createHumanMessage("");
  }
}
