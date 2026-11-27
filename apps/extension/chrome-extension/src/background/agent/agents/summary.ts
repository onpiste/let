/**
 * SummaryAgent using OpenAI SDK
 *
 * This agent generates summaries of task execution.
 */

import { createLogger } from "@onpiste/logger";
import { z } from "zod";
import { Actors, ExecutionState } from "../event/types";
import { type Message } from "../messages/types";
import { filterExternalContent } from "../messages/utils";
import type { AgentOutput } from "../types";
import { BaseAgent, type BaseAgentOptions, type ExtraAgentOptions } from "./base";
import {
  ChatModelAuthError,
  ChatModelBadRequestError,
  ChatModelForbiddenError,
  isAbortedError,
  isAuthenticationError,
  isBadRequestError,
  isForbiddenError,
  LLM_FORBIDDEN_ERROR_MESSAGE,
  RequestCancelledError,
} from "./errors";

const logger = createLogger("SummaryAgent");

// Define Zod schema for summary output - now just a string since we get natural text
export const summaryOutputSchema = z.object({
  summary: z.string(),
});

export type SummaryOutput = z.infer<typeof summaryOutputSchema>;

export class SummaryAgent extends BaseAgent<typeof summaryOutputSchema, SummaryOutput> {
  constructor(options: BaseAgentOptions, extraOptions?: Partial<ExtraAgentOptions>) {
    super(summaryOutputSchema, options, { ...extraOptions, id: "summary" });
  }

  async execute(): Promise<AgentOutput<SummaryOutput>> {
    try {
      this.context.emitEvent(Actors.SUMMARY, ExecutionState.STEP_START, "Generating summary...");

      // Get all messages from the message manager
      const nativeMessages = this.context.messageManager.getMessages();
      // Use full message history except the first one
      const summaryMessages: Message[] = [
        this.prompt.getSystemMessage(),
        ...nativeMessages.slice(1),
      ];

      // Legacy logic kept for rollback reference:
      // Remove images from last message if summary/planner vision is disabled and vision is enabled.
      // if (!this.context.options.useVisionForPlanner && this.context.options.useVision) {
      //   const lastStateMessage = summaryMessages[summaryMessages.length - 1];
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
      //   summaryMessages[summaryMessages.length - 1] = createHumanMessage(newMsg);
      // }

      // Convert to OpenAI format
      const messages = this.convertToOpenAIMessages(summaryMessages);

      // Invoke with JSON mode
      const modelOutput = await this.invokeJsonMode(messages);
      if (!modelOutput) {
        throw new Error("Failed to validate summary output");
      }

      // Clean the model output
      const summary = filterExternalContent(modelOutput.summary);

      const cleanedSummary: SummaryOutput = {
        summary,
      };

      this.context.emitEvent(
        Actors.SUMMARY,
        ExecutionState.STEP_OK,
        "Summary generated successfully",
      );
      logger.info("Summary generated", { length: summary.length });

      return {
        id: this.id,
        result: cleanedSummary,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Check if this is an authentication error
      if (isAuthenticationError(error)) {
        throw new ChatModelAuthError(errorMessage, error);
      } else if (isBadRequestError(error)) {
        throw new ChatModelBadRequestError(errorMessage, error);
      } else if (isAbortedError(error)) {
        throw new RequestCancelledError(errorMessage);
      } else if (isForbiddenError(error)) {
        throw new ChatModelForbiddenError(LLM_FORBIDDEN_ERROR_MESSAGE, error);
      }

      logger.error(`Summary generation failed: ${errorMessage}`);
      this.context.emitEvent(
        Actors.SUMMARY,
        ExecutionState.STEP_FAIL,
        `Summary generation failed: ${errorMessage}`,
      );
      return {
        id: this.id,
        error: errorMessage,
      };
    }
  }
}
