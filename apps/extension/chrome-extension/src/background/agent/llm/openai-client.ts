/**
 * OpenAI SDK wrapper with native tool calling support
 *
 * This client wraps the OpenAI SDK directly, providing:
 * - Native tool calling (function calling) support
 * - Gateway API compatibility for OpenRouter
 * - Token usage extraction
 * - Streaming support
 */

import OpenAI from "openai";

import { createLogger } from "@cot/extension-logger";

import type {
  ChatCompletionOptions,
  ChatCompletionResult,
  OpenAIClientConfig,
  TokenUsage,
  ToolCall
} from "./types";

const logger = createLogger("openai-client");

const DEFAULT_MAX_TOKENS = 1024 * 4;

/**
 * Check if the model is an OpenAI reasoning model (O-series or GPT-5)
 */
function isOpenAIReasoningModel(modelName: string): boolean {
  let modelNameWithoutProvider = modelName;
  if (modelName.startsWith("openai/")) {
    modelNameWithoutProvider = modelName.substring(7);
  }
  return (
    modelNameWithoutProvider.startsWith("o") ||
    (modelNameWithoutProvider.startsWith("gpt-5") &&
      !modelNameWithoutProvider.startsWith("gpt-5-chat"))
  );
}

/**
 * OpenAI client wrapper with Gateway support
 */
export class OpenAIClient {
  private client: OpenAI;
  private config: OpenAIClientConfig;

  constructor(config: OpenAIClientConfig) {
    this.config = config;
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
      defaultHeaders: config.headers,
      dangerouslyAllowBrowser: true
    });
  }

  /**
   * Get the model name
   */
  get modelName(): string {
    return this.config.modelName;
  }

  /**
   * Create a chat completion with optional tool calling
   */
  async createChatCompletion(
    options: ChatCompletionOptions
  ): Promise<ChatCompletionResult> {
    const startTime = performance.now();

    try {
      const requestParams: OpenAI.ChatCompletionCreateParamsNonStreaming = {
        model: this.config.modelName,
        messages: options.messages,
        stream: false
      };

      // Add tools if provided
      if (options.tools && options.tools.length > 0) {
        requestParams.tools = options.tools;
        requestParams.tool_choice = options.toolChoice ?? "auto";
      }

      // Add temperature and topP for non-reasoning models
      if (!isOpenAIReasoningModel(this.config.modelName)) {
        requestParams.temperature =
          options.temperature ?? this.config.temperature ?? 0.1;
        requestParams.top_p = options.topP ?? this.config.topP ?? 0.1;
        requestParams.max_tokens =
          options.maxTokens ?? this.config.maxTokens ?? DEFAULT_MAX_TOKENS;
      } else {
        // For reasoning models, use max_completion_tokens
        (requestParams as any).max_completion_tokens =
          options.maxTokens ?? this.config.maxTokens ?? DEFAULT_MAX_TOKENS;
      }

      // Add response format if specified
      if (options.responseFormat) {
        requestParams.response_format = options.responseFormat;
      }

      logger.debug(`[${this.config.modelName}] Creating chat completion`, {
        messageCount: options.messages.length,
        hasTools: !!options.tools,
        toolCount: options.tools?.length ?? 0
      });

      const response = await this.client.chat.completions.create(
        requestParams,
        {
          signal: options.signal
        }
      );

      const endTime = performance.now();
      const duration = Math.round(endTime - startTime);

      logger.debug(
        `[${this.config.modelName}] Chat completion received in ${duration}ms`
      );

      // Extract the response
      const choice = response.choices[0];
      const message = choice?.message;

      // Extract tool calls
      const toolCalls: ToolCall[] =
        message?.tool_calls
          ?.filter(
            (
              tc
            ): tc is OpenAI.ChatCompletionMessageToolCall & {
              type: "function";
            } => tc.type === "function" && "function" in tc
          )
          .map((tc) => ({
            id: tc.id,
            type: "function" as const,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments
            }
          })) ?? [];

      // Extract token usage
      const tokenUsage = this.extractTokenUsage(response);

      return {
        content: message?.content ?? null,
        toolCalls,
        tokenUsage,
        finishReason: choice?.finish_reason ?? null
      };
    } catch (error) {
      const endTime = performance.now();
      const duration = Math.round(endTime - startTime);
      logger.error(
        `[${this.config.modelName}] Chat completion failed after ${duration}ms`,
        error
      );
      throw error;
    }
  }

  /**
   * Create a streaming chat completion
   */
  async createStreamingChatCompletion(
    options: ChatCompletionOptions,
    onContent?: (content: string) => void,
    onToolCall?: (toolCall: ToolCall) => void
  ): Promise<ChatCompletionResult> {
    const requestParams: OpenAI.ChatCompletionCreateParamsStreaming = {
      model: this.config.modelName,
      messages: options.messages,
      stream: true,
      stream_options: { include_usage: true }
    };

    // Add tools if provided
    if (options.tools && options.tools.length > 0) {
      requestParams.tools = options.tools;
      requestParams.tool_choice = options.toolChoice ?? "auto";
    }

    // Add temperature and topP for non-reasoning models
    if (!isOpenAIReasoningModel(this.config.modelName)) {
      requestParams.temperature =
        options.temperature ?? this.config.temperature ?? 0.1;
      requestParams.top_p = options.topP ?? this.config.topP ?? 0.1;
      requestParams.max_tokens =
        options.maxTokens ?? this.config.maxTokens ?? DEFAULT_MAX_TOKENS;
    }

    const stream = await this.client.chat.completions.create(requestParams, {
      signal: options.signal
    });

    let content = "";
    const toolCallsMap = new Map<
      number,
      { id: string; name: string; arguments: string }
    >();
    let tokenUsage: TokenUsage | undefined;
    let finishReason: string | null = null;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;

      // Handle content streaming
      if (delta?.content) {
        content += delta.content;
        onContent?.(delta.content);
      }

      // Handle tool calls streaming
      if (delta?.tool_calls) {
        for (const tc of delta.tool_calls as Array<{
          index: number;
          id?: string;
          function?: { name?: string; arguments?: string };
        }>) {
          const index = tc.index;
          if (!toolCallsMap.has(index)) {
            toolCallsMap.set(index, {
              id: tc.id ?? "",
              name: tc.function?.name ?? "",
              arguments: tc.function?.arguments ?? ""
            });
          } else {
            const existing = toolCallsMap.get(index)!;
            if (tc.id) {
              existing.id = tc.id;
            }
            if (tc.function?.name) {
              existing.name = tc.function.name;
            }
            if (tc.function?.arguments) {
              existing.arguments += tc.function.arguments;
            }
          }
        }
      }

      // Handle finish reason
      if (chunk.choices[0]?.finish_reason) {
        finishReason = chunk.choices[0].finish_reason;
      }

      // Handle usage (comes at the end with stream_options.include_usage)
      if (chunk.usage) {
        tokenUsage = {
          promptTokens: chunk.usage.prompt_tokens,
          completionTokens: chunk.usage.completion_tokens,
          totalTokens: chunk.usage.total_tokens
        };
      }
    }

    // Convert tool calls map to array
    const toolCalls: ToolCall[] = Array.from(toolCallsMap.values()).map(
      (tc) => ({
        id: tc.id,
        type: "function" as const,
        function: {
          name: tc.name,
          arguments: tc.arguments
        }
      })
    );

    // Notify about completed tool calls
    for (const tc of toolCalls) {
      onToolCall?.(tc);
    }

    return {
      content: content || null,
      toolCalls,
      tokenUsage,
      finishReason
    };
  }

  /**
   * Extract token usage from OpenAI response
   */
  private extractTokenUsage(
    response: OpenAI.ChatCompletion
  ): TokenUsage | undefined {
    if (response.usage) {
      return {
        promptTokens: response.usage.prompt_tokens,
        completionTokens: response.usage.completion_tokens,
        totalTokens: response.usage.total_tokens
      };
    }
    return undefined;
  }
}

/**
 * Create an OpenAI client from config
 */
export function createOpenAIClient(config: OpenAIClientConfig): OpenAIClient {
  logger.debug(`Creating OpenAI client for ${config.modelName}`, {
    baseUrl: config.baseUrl,
    hasHeaders: !!config.headers
  });

  return new OpenAIClient(config);
}

/**
 * Export types for external use
 */
export type {
  ChatCompletionOptions,
  ChatCompletionResult,
  OpenAIClientConfig,
  TokenUsage,
  ToolCall
};
