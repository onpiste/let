/**
 * The parts of the OpenAI Chat Completions API that the LLM route accepts
 * and returns. Only what clients send is modelled; unknown fields are
 * ignored.
 */

type TextContent = { type: "text"; text: string };
type ImageContent = { type: "image_url"; image_url: { url: string } };
export type ContentPart = TextContent | ImageContent | { type: string };

export type OpenAIToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type OpenAIMessage =
  | {
      role: "system" | "developer";
      content: string | ContentPart[];
    }
  | { role: "user"; content: string | ContentPart[] }
  | {
      role: "assistant";
      content?: string | ContentPart[] | null;
      tool_calls?: OpenAIToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string | ContentPart[] };

export type OpenAITool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type OpenAIToolChoice =
  | "auto"
  | "none"
  | "required"
  | { type: "function"; function: { name: string } };

export type ChatCompletionRequest = {
  messages: OpenAIMessage[];
  tools?: OpenAITool[];
  tool_choice?: OpenAIToolChoice;
  stream?: boolean;
  stream_options?: { include_usage?: boolean };
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  response_format?: {
    type: "text" | "json_object" | "json_schema";
    json_schema?: { schema?: Record<string, unknown> };
  };
};

export type OpenAIUsage = {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
};

export type OpenAIFinishReason =
  | "stop"
  | "length"
  | "tool_calls"
  | "content_filter";
