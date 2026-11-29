/**
 * Message types for the agent system (replacing LangChain message types)
 */

/**
 * Content part for multimodal messages
 */
export type MessageContentPart =
  | { type: "text"; text: string }
  | {
      type: "image_url";
      image_url: { url: string; detail?: "auto" | "low" | "high" };
    };

/**
 * Message content - can be a string or array of content parts
 */
export type MessageContent = string | MessageContentPart[];

/**
 * Base message interface
 */
interface BaseMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: MessageContent;
  name?: string;
}

/**
 * System message
 */
export interface SystemMessage extends BaseMessage {
  role: "system";
  content: string;
}

/**
 * User/Human message
 */
export interface HumanMessage extends BaseMessage {
  role: "user";
}

/**
 * Assistant/AI message
 */
export interface AIMessage extends BaseMessage {
  role: "assistant";
  tool_calls?: ToolCallMessage[];
}

/**
 * Tool call in an assistant message
 */
export interface ToolCallMessage {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * Tool response message
 */
export interface ToolMessage extends BaseMessage {
  role: "tool";
  tool_call_id: string;
  content: string;
}

/**
 * Union type for all message types
 */
export type Message = SystemMessage | HumanMessage | AIMessage | ToolMessage;

/**
 * Helper functions to create messages
 */
export function createSystemMessage(content: string): SystemMessage {
  return { role: "system", content };
}

export function createHumanMessage(content: MessageContent): HumanMessage {
  return { role: "user", content };
}

export function createAIMessage(
  content: MessageContent,
  toolCalls?: ToolCallMessage[]
): AIMessage {
  const msg: AIMessage = { role: "assistant", content };
  if (toolCalls) {
    msg.tool_calls = toolCalls;
  }
  return msg;
}

export function createToolMessage(
  content: string,
  toolCallId: string
): ToolMessage {
  return { role: "tool", content, tool_call_id: toolCallId };
}

/**
 * Check if content is multimodal (has images)
 */
function isMultimodalContent(
  content: MessageContent
): content is MessageContentPart[] {
  return Array.isArray(content);
}

/**
 * Get text content from message
 */
function getTextContent(content: MessageContent): string {
  if (typeof content === "string") {
    return content;
  }
  return content
    .filter(
      (part): part is { type: "text"; text: string } => part.type === "text"
    )
    .map((part) => part.text)
    .join("");
}

/**
 * Check if message has images
 */
function hasImages(content: MessageContent): boolean {
  if (typeof content === "string") {
    return false;
  }
  return content.some((part) => part.type === "image_url");
}
