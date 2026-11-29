/**
 * PlannerAgent using OpenAI SDK with JSON mode
 *
 * This agent uses OpenAI's JSON mode for structured output instead of
 * LangChain's withStructuredOutput. It provides planning capabilities
 * for complex multi-step browser tasks.
 */

import { z } from "zod";

import { createLogger } from "@cot/extension-logger";

import { Actors, ExecutionState } from "../event/types";
import { type Message } from "../messages/types";
import { filterExternalContent } from "../messages/utils";
import type { AgentOutput } from "../types";
import {
  BaseAgent,
  type BaseAgentOptions,
  type ExtraAgentOptions
} from "./base";
import {
  ChatModelAuthError,
  ChatModelBadRequestError,
  ChatModelForbiddenError,
  isAbortedError,
  isAuthenticationError,
  isBadRequestError,
  isForbiddenError,
  LLM_FORBIDDEN_ERROR_MESSAGE,
  RequestCancelledError
} from "./errors";

const logger = createLogger("PlannerAgent");

/**
 * Schema for planner output
 */
export const plannerOutputSchema = z.object({
  observation: z.string(),
  challenges: z.string(),
  done: z.union([
    z.boolean(),
    z.string().transform((val) => {
      if (val.toLowerCase() === "true") {
        return true;
      }
      if (val.toLowerCase() === "false") {
        return false;
      }
      throw new Error("Invalid boolean string");
    })
  ]),
  next_steps: z.string(),
  final_answer: z.string(),
  reasoning: z.string(),
  web_task: z.union([
    z.boolean(),
    z.string().transform((val) => {
      if (val.toLowerCase() === "true") {
        return true;
      }
      if (val.toLowerCase() === "false") {
        return false;
      }
      throw new Error("Invalid boolean string");
    })
  ])
});

export type PlannerOutput = z.infer<typeof plannerOutputSchema>;

/**
 * PlannerAgent using OpenAI SDK
 */
export class PlannerAgent extends BaseAgent<
  typeof plannerOutputSchema,
  PlannerOutput
> {
  constructor(
    options: BaseAgentOptions,
    extraOptions?: Partial<ExtraAgentOptions>
  ) {
    super(plannerOutputSchema, options, { ...extraOptions, id: "planner" });
  }

  /**
   * Execute the planner agent
   */
  async execute(): Promise<AgentOutput<PlannerOutput>> {
    try {
      this.context.emitEvent(
        Actors.PLANNER,
        ExecutionState.STEP_START,
        "Planning..."
      );

      // Get all messages from the message manager
      const nativeMessages = this.context.messageManager.getMessages();

      // Use full message history except the first one (system message)
      const plannerMessages: Message[] = [
        this.prompt.getSystemMessage(),
        ...nativeMessages.slice(1)
      ];

      // Legacy logic kept for rollback reference:
      // Remove images from last message if planner vision is disabled and navigator vision is enabled.
      // if (!this.context.options.useVisionForPlanner && this.context.options.useVision) {
      //   const lastStateMessage = plannerMessages[plannerMessages.length - 1];
      //   let newMsg = "";
      //
      //   if (Array.isArray(lastStateMessage.content)) {
      //     for (const msg of lastStateMessage.content) {
      //       if (
      //         typeof msg === "object" &&
      //         msg !== null &&
      //         "type" in msg &&
      //         msg.type === "text" &&
      //         "text" in msg
      //       ) {
      //         newMsg += msg.text;
      //       }
      //       // Skip image_url messages
      //     }
      //   } else {
      //     newMsg =
      //       typeof lastStateMessage.content === "string"
      //         ? lastStateMessage.content
      //         : JSON.stringify(lastStateMessage.content);
      //   }
      //
      //   plannerMessages[plannerMessages.length - 1] = createHumanMessage(newMsg);
      // }

      // Convert to OpenAI format
      const messages = this.convertToOpenAIMessages(plannerMessages);

      // Invoke with JSON mode
      const modelOutput = await this.invokeJsonMode(messages);

      if (!modelOutput) {
        throw new Error("Failed to validate planner output");
      }

      logger.info("[Planner] plan from chat/completions", {
        observation: modelOutput.observation,
        done: modelOutput.done,
        web_task: modelOutput.web_task,
        challenges: modelOutput.challenges,
        next_steps: modelOutput.next_steps,
        reasoning: modelOutput.reasoning,
        final_answer: modelOutput.final_answer
      });

      logger.info(`[TRACE:${this.context.traceId}] PLANNER_RESULT`, {
        observation: modelOutput.observation,
        done: modelOutput.done,
        web_task: modelOutput.web_task,
        challenges: modelOutput.challenges,
        next_steps: modelOutput.next_steps,
        reasoning: modelOutput.reasoning,
        final_answer: modelOutput.final_answer,
        tokenUsage: this.context.lastTokenUsage
      });

      // Clean the model output
      const observation = filterExternalContent(modelOutput.observation);
      const final_answer = filterExternalContent(modelOutput.final_answer);
      const next_steps = filterExternalContent(modelOutput.next_steps);
      const challenges = filterExternalContent(modelOutput.challenges);
      const reasoning = filterExternalContent(modelOutput.reasoning);

      const cleanedPlan: PlannerOutput = {
        ...modelOutput,
        observation,
        challenges,
        reasoning,
        final_answer,
        next_steps
      };

      // Emit different events based on task completion status
      if (cleanedPlan.done) {
        // Final answer: use STEP_OK
        this.context.emitEvent(
          Actors.PLANNER,
          ExecutionState.STEP_OK,
          cleanedPlan.final_answer
        );
      } else {
        // Intermediate steps: use STEP_THINKING
        this.context.emitEvent(
          Actors.PLANNER,
          ExecutionState.STEP_THINKING,
          cleanedPlan.next_steps
        );
      }

      return {
        id: this.id,
        result: cleanedPlan,
        tokenUsage: this.context.lastTokenUsage
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      // Check error types
      if (isAuthenticationError(error)) {
        throw new ChatModelAuthError(errorMessage, error);
      } else if (isBadRequestError(error)) {
        throw new ChatModelBadRequestError(errorMessage, error);
      } else if (isAbortedError(error)) {
        throw new RequestCancelledError(errorMessage);
      } else if (isForbiddenError(error)) {
        throw new ChatModelForbiddenError(LLM_FORBIDDEN_ERROR_MESSAGE, error);
      }

      logger.error(`Planning failed: ${errorMessage}`);
      this.context.emitEvent(
        Actors.PLANNER,
        ExecutionState.STEP_FAIL,
        `Planning failed: ${errorMessage}`
      );

      return {
        id: this.id,
        error: errorMessage,
        tokenUsage: this.context.lastTokenUsage
      };
    }
  }
}
