/**
 * Type definitions for the OpenAI SDK wrapper
 */

import type OpenAI from "openai";

/**
 * OpenAI tool definition format
 */
export interface OpenAITool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/**
 * Tool call from OpenAI response
 */
export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * Parsed tool call with arguments already parsed
 */
export interface ParsedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Token usage information
 */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens?: number;
}

/**
 * Message types for OpenAI chat completions
 */
export type ChatMessage = OpenAI.ChatCompletionMessageParam;
export type SystemMessage = OpenAI.ChatCompletionSystemMessageParam;
export type UserMessage = OpenAI.ChatCompletionUserMessageParam;
export type AssistantMessage = OpenAI.ChatCompletionAssistantMessageParam;
export type ToolMessage = OpenAI.ChatCompletionToolMessageParam;

/**
 * Content part types for multimodal messages
 */
export type ContentPart = OpenAI.ChatCompletionContentPart;
export type TextContentPart = OpenAI.ChatCompletionContentPartText;
export type ImageContentPart = OpenAI.ChatCompletionContentPartImage;

/**
 * Chat completion response
 */
export interface ChatCompletionResult {
  content: string | null;
  toolCalls: ToolCall[];
  tokenUsage: TokenUsage | undefined;
  finishReason: string | null;
}

/**
 * Options for creating a chat completion
 */
export interface ChatCompletionOptions {
  messages: ChatMessage[];
  tools?: OpenAITool[];
  toolChoice?: "auto" | "none" | "required" | { type: "function"; function: { name: string } };
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  responseFormat?: { type: "text" | "json_object" };
  signal?: AbortSignal;
}

/**
 * Configuration for the OpenAI client
 */
export interface OpenAIClientConfig {
  modelName: string;
  apiKey: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
}

/**
 * Result from streaming chat completion
 */
export interface StreamingChatResult {
  content: string;
  toolCalls: ToolCall[];
  tokenUsage: TokenUsage | undefined;
}
