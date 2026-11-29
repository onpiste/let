import type {
  FinishReason,
  LanguageModelUsage,
  TextStreamPart,
  ToolSet
} from "ai";

import type {
  OpenAIFinishReason,
  OpenAIToolCall,
  OpenAIUsage
} from "./openai-types";

type ToolCallLike = { toolCallId: string; toolName: string; input: unknown };

/** The fields every completion and chunk repeats. */
export type CompletionMeta = { id: string; created: number; model: string };

export function completionMeta(model: string): CompletionMeta {
  return {
    id: `chatcmpl-${crypto.randomUUID()}`,
    created: Math.floor(Date.now() / 1000),
    model
  };
}

function finishReason(reason: FinishReason): OpenAIFinishReason {
  switch (reason) {
    case "length":
      return "length";
    case "tool-calls":
      return "tool_calls";
    case "content-filter":
      return "content_filter";
    default:
      return "stop";
  }
}

function usage(total: LanguageModelUsage): OpenAIUsage {
  const prompt = total.inputTokens ?? 0;
  const completion = total.outputTokens ?? 0;
  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: total.totalTokens ?? prompt + completion
  };
}

function toolCall(call: ToolCallLike): OpenAIToolCall {
  return {
    id: call.toolCallId,
    type: "function",
    function: { name: call.toolName, arguments: JSON.stringify(call.input) }
  };
}

/** A non-streaming `chat.completion` body. */
export function completionBody(
  meta: CompletionMeta,
  result: {
    text: string;
    toolCalls: ToolCallLike[];
    finishReason: FinishReason;
    usage: LanguageModelUsage;
  }
) {
  const calls = result.toolCalls.map(toolCall);
  return {
    ...meta,
    object: "chat.completion",
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: result.text || null,
          ...(calls.length ? { tool_calls: calls } : {})
        },
        finish_reason: calls.length
          ? "tool_calls"
          : finishReason(result.finishReason)
      }
    ],
    usage: usage(result.usage)
  };
}

/**
 * Server-sent `chat.completion.chunk` events, ending with `[DONE]`. Tool
 * calls are sent whole, once the model has finished each one.
 */
export function completionStream(
  meta: CompletionMeta,
  parts: AsyncIterable<TextStreamPart<ToolSet>>,
  includeUsage: boolean,
  onError: (error: unknown) => void
) {
  const encoder = new TextEncoder();
  const event = (data: unknown) =>
    encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
  const chunk = (delta: object, finish: OpenAIFinishReason | null = null) =>
    event({
      ...meta,
      object: "chat.completion.chunk",
      choices: [{ index: 0, delta, finish_reason: finish }]
    });

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(chunk({ role: "assistant", content: "" }));
      let toolIndex = 0;
      try {
        for await (const part of parts) {
          if (part.type === "text-delta") {
            controller.enqueue(chunk({ content: part.text }));
          } else if (part.type === "tool-call") {
            const call = { index: toolIndex++, ...toolCall(part) };
            controller.enqueue(chunk({ tool_calls: [call] }));
          } else if (part.type === "error") {
            throw part.error;
          } else if (part.type === "finish") {
            const reason =
              toolIndex > 0 ? "tool_calls" : finishReason(part.finishReason);
            controller.enqueue(chunk({}, reason));
            if (includeUsage) {
              controller.enqueue(
                event({
                  ...meta,
                  object: "chat.completion.chunk",
                  choices: [],
                  usage: usage(part.totalUsage)
                })
              );
            }
          }
        }
      } catch (error) {
        onError(error);
        // The OpenAI SDK raises an `error` event as an APIError.
        controller.enqueue(event({ error: { message: String(error) } }));
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    }
  });
}
