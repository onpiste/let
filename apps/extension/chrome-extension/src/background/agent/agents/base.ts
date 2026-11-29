/**
 * BaseAgent using OpenAI SDK with native tool calling
 *
 * This agent uses OpenAI SDK directly for LLM interaction.
 * It provides:
 * - Native tool calling (function calling) support
 * - Simplified response handling
 * - Better token usage tracking
 */

import type { z } from "zod";

import { createLogger } from "@cot/extension-logger";

import type { Action } from "../actions/builder";
import { toolRegistry } from "../actions/tool-registry";
import type { OpenAIClient, TokenUsage } from "../llm";
import type { ChatMessage, OpenAITool, ToolCall } from "../llm/types";
import type { Message } from "../messages/types";
import { extractJsonFromModelOutput, removeThinkTags } from "../messages/utils";
import type { BasePrompt } from "../prompts/base";
import {
  ActionResult,
  type AgentContext,
  type AgentOutput,
  type WrappedActionResult
} from "../types";
import { isAbortedError, ResponseParseError } from "./errors";

function lastMessagePreview(messages: ChatMessage[]): string {
  const last = messages.at(-1);
  if (!last) {
    return "";
  }
  const c = last.content;
  return typeof c === "string"
    ? c.slice(0, 300)
    : JSON.stringify(c).slice(0, 300);
}

const logger = createLogger("BaseAgent");

export type CallOptions = Record<string, unknown>;

/**
 * Options for creating a BaseAgent
 */
export interface BaseAgentOptions {
  openaiClient: OpenAIClient;
  context: AgentContext;
  prompt: BasePrompt;
  provider?: string;
}

/**
 * Extra options for agent configuration
 */
export interface ExtraAgentOptions {
  id?: string;
  callOptions?: CallOptions;
  useToolCalling?: boolean;
}

/**
 * Result from invoking the agent with tool calling
 */
export interface AgentInvokeResult<T> {
  /** The parsed model output (if available) */
  output?: T;
  /** Tool calls returned by the model */
  toolCalls: ToolCall[];
  /** Token usage for this invocation */
  tokenUsage?: TokenUsage;
  /** Raw content from the model */
  content: string | null;
}

/**
 * Base class for all agents using OpenAI SDK
 * @param T - The Zod schema for the model output
 * @param M - The type of the result field of the agent output
 */
export abstract class BaseAgent<T extends z.ZodType, M = unknown> {
  protected id: string;
  protected openaiClient: OpenAIClient;
  protected prompt: BasePrompt;
  protected context: AgentContext;
  protected actions: Record<string, Action> = {};
  protected modelOutputSchema: T;
  protected modelName: string;
  protected provider: string;
  protected useToolCalling: boolean;
  protected callOptions?: CallOptions;
  declare ModelOutput: z.infer<T>;

  constructor(
    modelOutputSchema: T,
    options: BaseAgentOptions,
    extraOptions?: Partial<ExtraAgentOptions>
  ) {
    this.modelOutputSchema = modelOutputSchema;
    this.openaiClient = options.openaiClient;
    this.prompt = options.prompt;
    this.context = options.context;
    this.provider = options.provider || "";
    this.modelName = this.openaiClient.modelName;

    // Extra options
    this.id = extraOptions?.id || "agent";
    this.callOptions = extraOptions?.callOptions;
    this.useToolCalling =
      extraOptions?.useToolCalling ?? this.shouldUseToolCalling();
  }

  /**
   * Determine if tool calling should be used based on model/provider
   */
  private shouldUseToolCalling(): boolean {
    // Disable tool calling for certain models
    if (
      this.modelName === "deepseek-reasoner" ||
      this.modelName === "deepseek-r1"
    ) {
      return false;
    }

    return true;
  }

  /**
   * Invoke the LLM with tool calling support
   */
  async invokeWithTools(
    messages: ChatMessage[],
    tools?: OpenAITool[]
  ): Promise<AgentInvokeResult<this["ModelOutput"]>> {
    logger.debug(`[${this.modelName}] Invoking with tools`, {
      messageCount: messages.length,
      toolCount: tools?.length ?? 0,
      useToolCalling: this.useToolCalling
    });

    logger.info(`[TRACE:${this.context.traceId}] LLM_INPUT`, {
      agent: this.id,
      model: this.modelName,
      messageCount: messages.length,
      lastMessage: lastMessagePreview(messages)
    });

    try {
      const result = await this.openaiClient.createChatCompletion({
        messages,
        tools: this.useToolCalling ? tools : undefined,
        toolChoice: this.useToolCalling && tools?.length ? "auto" : undefined,
        signal: this.context.controller.signal
      });

      // Update token usage in context
      if (result.tokenUsage) {
        this.context.lastTokenUsage = {
          promptTokens: result.tokenUsage.promptTokens,
          completionTokens: result.tokenUsage.completionTokens
        };
      }

      logger.info(`[TRACE:${this.context.traceId}] LLM_OUTPUT`, {
        agent: this.id,
        model: this.modelName,
        tokenUsage: result.tokenUsage,
        toolCallCount: result.toolCalls.length,
        contentPreview: result.content?.slice(0, 300) ?? null
      });

      // If we have tool calls, return them
      if (result.toolCalls.length > 0) {
        logger.debug(
          `[${this.modelName}] Received ${result.toolCalls.length} tool calls`
        );
        return {
          toolCalls: result.toolCalls,
          tokenUsage: result.tokenUsage,
          content: result.content
        };
      }

      // If we have content, try to parse it
      if (result.content) {
        const parsed = this.parseContent(result.content);
        return {
          output: parsed,
          toolCalls: [],
          tokenUsage: result.tokenUsage,
          content: result.content
        };
      }

      throw new Error("No content or tool calls in response");
    } catch (error) {
      if (isAbortedError(error)) {
        throw error;
      }
      logger.error(`[${this.modelName}] LLM call failed:`, error);
      throw error;
    }
  }

  /**
   * Invoke the LLM without tool calling (JSON mode)
   */
  async invokeJsonMode(messages: ChatMessage[]): Promise<this["ModelOutput"]> {
    logger.debug(`[${this.modelName}] Invoking in JSON mode`, {
      messageCount: messages.length
    });

    logger.info(`[TRACE:${this.context.traceId}] LLM_INPUT`, {
      agent: this.id,
      model: this.modelName,
      mode: "json",
      messageCount: messages.length,
      lastMessage: lastMessagePreview(messages)
    });

    try {
      const result = await this.openaiClient.createChatCompletion({
        messages,
        responseFormat: { type: "json_object" },
        signal: this.context.controller.signal
      });

      // Update token usage in context
      if (result.tokenUsage) {
        this.context.lastTokenUsage = {
          promptTokens: result.tokenUsage.promptTokens,
          completionTokens: result.tokenUsage.completionTokens
        };
      }

      logger.info(`[TRACE:${this.context.traceId}] LLM_OUTPUT`, {
        agent: this.id,
        model: this.modelName,
        mode: "json",
        tokenUsage: result.tokenUsage,
        contentPreview: result.content?.slice(0, 300) ?? null
      });

      if (result.content) {
        const parsed = this.parseContent(result.content);
        if (parsed) {
          return parsed;
        }
      }

      throw new ResponseParseError("Failed to parse JSON response");
    } catch (error) {
      if (isAbortedError(error)) {
        throw error;
      }
      logger.error(`[${this.modelName}] JSON mode call failed:`, error);
      throw error;
    }
  }

  /**
   * Parse content from model response
   */
  protected parseContent(content: string): this["ModelOutput"] | undefined {
    // Remove think tags if present
    const cleanContent = removeThinkTags(content);

    try {
      // Try to parse as JSON directly
      const json = JSON.parse(cleanContent);
      return this.validateModelOutput(json);
    } catch {
      // Try to extract JSON from the content
      try {
        const extracted = extractJsonFromModelOutput(cleanContent);
        return this.validateModelOutput(extracted);
      } catch (error) {
        logger.error(
          `[${this.modelName}] Failed to extract JSON from content:`,
          error
        );
        return undefined;
      }
    }
  }

  /**
   * Validate model output against the schema
   */
  protected validateModelOutput(
    data: unknown
  ): this["ModelOutput"] | undefined {
    if (!this.modelOutputSchema || !data) {
      return undefined;
    }
    try {
      return this.modelOutputSchema.parse(data);
    } catch (error) {
      logger.error("validateModelOutput failed:", error);
      throw new ResponseParseError("Could not validate model output");
    }
  }

  /**
   * Execute tool calls and return results
   */
  async executeToolCalls(
    toolCalls: ToolCall[]
  ): Promise<WrappedActionResult[]> {
    const results: WrappedActionResult[] = [];

    for (const toolCall of toolCalls) {
      try {
        const args = JSON.parse(toolCall.function.arguments);
        const actionResult = await toolRegistry.executeTool(
          toolCall.function.name,
          args
        );

        results.push({
          ...actionResult,
          toolCallId: toolCall.id
        });
      } catch (error) {
        logger.error(
          `Failed to execute tool ${toolCall.function.name}:`,
          error
        );
        results.push({
          ...new ActionResult({
            error: error instanceof Error ? error.message : String(error),
            success: false
          }),
          toolCallId: toolCall.id
        });
      }
    }

    return results;
  }

  /**
   * Get tools for OpenAI from the tool registry
   */
  protected getToolsForOpenAI(): OpenAITool[] {
    return toolRegistry.getToolsForOpenAI();
  }

  /**
   * Convert native Message objects to OpenAI ChatMessage format
   * This handles system, user, assistant, and tool messages with multimodal content support
   */
  protected convertToOpenAIMessages(messages: Message[]): ChatMessage[] {
    return messages.map((msg) => {
      if (msg.role === "system") {
        return {
          role: "system" as const,
          content:
            typeof msg.content === "string"
              ? msg.content
              : JSON.stringify(msg.content)
        };
      } else if (msg.role === "user") {
        // Handle multimodal content
        if (Array.isArray(msg.content)) {
          return {
            role: "user" as const,
            content: msg.content.map((part) => {
              if (part.type === "image_url") {
                return {
                  type: "image_url" as const,
                  image_url: part.image_url
                };
              } else if (part.type === "text") {
                return { type: "text" as const, text: part.text };
              }
              return { type: "text" as const, text: JSON.stringify(part) };
            })
          };
        }
        return {
          role: "user" as const,
          content: msg.content
        };
      } else if (msg.role === "assistant") {
        // Handle AI messages with tool calls
        if (
          "tool_calls" in msg &&
          msg.tool_calls &&
          msg.tool_calls.length > 0
        ) {
          return {
            role: "assistant" as const,
            content: typeof msg.content === "string" ? msg.content : null,
            tool_calls: msg.tool_calls.map((tc) => ({
              id: tc.id,
              type: "function" as const,
              function: {
                name: tc.function.name,
                arguments: tc.function.arguments
              }
            }))
          };
        }
        return {
          role: "assistant" as const,
          content:
            typeof msg.content === "string"
              ? msg.content
              : JSON.stringify(msg.content)
        };
      } else if (msg.role === "tool") {
        return {
          role: "tool" as const,
          tool_call_id: (msg as { tool_call_id: string }).tool_call_id,
          content:
            typeof msg.content === "string"
              ? msg.content
              : JSON.stringify(msg.content)
        };
      }

      // Default to user message for unknown types
      // This should never happen due to exhaustive type checking above,
      // but TypeScript needs this fallback
      const fallbackMsg = msg as Message;
      return {
        role: "user" as const,
        content:
          typeof fallbackMsg.content === "string"
            ? fallbackMsg.content
            : JSON.stringify(fallbackMsg.content)
      };
    });
  }

  /**
   * Execute the agent and return the result
   */
  abstract execute(): Promise<AgentOutput<M>>;
}
