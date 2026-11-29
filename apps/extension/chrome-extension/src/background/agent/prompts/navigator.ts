/**
 * Navigator agent prompt
 *
 * This version uses native message types instead of LangChain.
 */

import type { AgentContext } from "@src/background/agent/types";

import {
  createSystemMessage,
  type HumanMessage,
  type SystemMessage
} from "../messages/types";
import { BasePrompt } from "./base";
import { navigatorSystemPromptTemplate } from "./templates/navigator";

export class NavigatorPrompt extends BasePrompt {
  private systemMessage: SystemMessage;

  constructor(readonly maxActionsPerStep = 10) {
    super();

    const promptTemplate = navigatorSystemPromptTemplate;
    // Format the template with the maxActionsPerStep
    const formattedPrompt = promptTemplate
      .replace("{{max_actions}}", maxActionsPerStep.toString())
      .trim();
    this.systemMessage = createSystemMessage(formattedPrompt);
  }

  getSystemMessage(): SystemMessage {
    /**
     * Get the system prompt for the agent.
     *
     * @returns SystemMessage containing the formatted system prompt
     */
    return this.systemMessage;
  }

  async getUserMessage(context: AgentContext): Promise<HumanMessage> {
    return await this.buildBrowserStateUserMessage(context);
  }
}
