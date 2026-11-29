import {
  type ImagePart,
  jsonSchema,
  type ModelMessage,
  type TextPart,
  tool,
  type ToolChoice,
  type ToolSet
} from "ai";

import type {
  ChatCompletionRequest,
  ContentPart,
  OpenAIMessage,
  OpenAITool,
  OpenAIToolChoice
} from "./openai-types";

/** A request the route can't serve; answered with 400, logged at warn. */
export class BadRequest extends Error {}

/** What `generateText`/`streamText` need, taken from an OpenAI request. */
export type CallOptions = {
  messages: ModelMessage[];
  /** OpenAI clients put system prompts in `messages`, sometimes mid-chat. */
  allowSystemInMessages: true;
  tools?: ToolSet;
  toolChoice?: ToolChoice<ToolSet>;
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
};

function isText(part: ContentPart): part is { type: "text"; text: string } {
  return part.type === "text" && "text" in part;
}

function isImage(
  part: ContentPart
): part is { type: "image_url"; image_url: { url: string } } {
  return part.type === "image_url" && "image_url" in part;
}

function textOf(content: string | ContentPart[] | null | undefined) {
  if (content == null) return "";
  if (typeof content === "string") return content;
  return content
    .filter(isText)
    .map((part) => part.text)
    .join("\n");
}

function userContent(
  content: string | ContentPart[]
): string | (TextPart | ImagePart)[] {
  if (typeof content === "string") return content;
  return content.flatMap((part): (TextPart | ImagePart)[] => {
    if (isText(part)) return [{ type: "text", text: part.text }];
    // data: and https: URLs both work; the SDK fetches or decodes them.
    if (isImage(part)) {
      return [{ type: "image", image: new URL(part.image_url.url) }];
    }
    return [];
  });
}

function parseArguments(raw: string): unknown {
  try {
    // Trust boundary: model output echoed back by the client.
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

function toModelMessages(messages: OpenAIMessage[]): ModelMessage[] {
  // Tool results name only the call id; the SDK also wants the tool name.
  const toolNames = new Map<string, string>();
  return messages.map((message): ModelMessage => {
    switch (message.role) {
      case "system":
      case "developer":
        return { role: "system", content: textOf(message.content) };
      case "user":
        return { role: "user", content: userContent(message.content) };
      case "assistant": {
        const calls = (message.tool_calls ?? []).map((call) => {
          toolNames.set(call.id, call.function.name);
          return {
            type: "tool-call" as const,
            toolCallId: call.id,
            toolName: call.function.name,
            input: parseArguments(call.function.arguments)
          };
        });
        const text = textOf(message.content);
        return {
          role: "assistant",
          content: [
            ...(text ? [{ type: "text" as const, text }] : []),
            ...calls
          ]
        };
      }
      case "tool":
        return {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: message.tool_call_id,
              toolName: toolNames.get(message.tool_call_id) ?? "tool",
              output: { type: "text", value: textOf(message.content) }
            }
          ]
        };
      default:
        throw new BadRequest("Unsupported message role.");
    }
  });
}

/** Function tools without `execute`, so calls come back to the client. */
function toToolSet(tools: OpenAITool[]): ToolSet {
  const set: ToolSet = {};
  for (const { function: fn } of tools) {
    set[fn.name] = tool({
      description: fn.description,
      inputSchema: jsonSchema(fn.parameters ?? { type: "object" })
    });
  }
  return set;
}

function toToolChoice(choice: OpenAIToolChoice): ToolChoice<ToolSet> {
  if (typeof choice === "string") return choice;
  return { type: "tool", toolName: choice.function.name };
}

/** JSON mode as an instruction, since not every provider has one. */
function jsonInstruction(format: ChatCompletionRequest["response_format"]) {
  if (!format || format.type === "text") return null;
  const schema = format.json_schema?.schema;
  return schema
    ? `Reply with only a JSON object matching this JSON Schema:\n${JSON.stringify(schema)}`
    : "Reply with only a valid JSON object.";
}

/** Checks and converts a parsed request body. Throws BadRequest. */
export function toCallOptions(body: unknown): {
  options: CallOptions;
  stream: boolean;
  includeUsage: boolean;
} {
  // Trust boundary: the shape is checked below as far as we rely on it.
  const request = body as Partial<ChatCompletionRequest> | null;
  if (!request || !Array.isArray(request.messages)) {
    throw new BadRequest("`messages` must be an array.");
  }
  const messages = toModelMessages(request.messages);
  const json = jsonInstruction(request.response_format);
  if (json) messages.unshift({ role: "system", content: json });

  const tools = request.tools?.length ? toToolSet(request.tools) : undefined;
  return {
    options: {
      messages,
      allowSystemInMessages: true,
      tools,
      toolChoice:
        tools && request.tool_choice
          ? toToolChoice(request.tool_choice)
          : undefined,
      temperature: request.temperature,
      topP: request.top_p,
      maxOutputTokens: request.max_completion_tokens ?? request.max_tokens
    },
    stream: request.stream === true,
    includeUsage: request.stream_options?.include_usage === true
  };
}
