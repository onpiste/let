import { generateText, streamText } from "ai";

import type { Settings } from "@runlet/shared";

import { languageModelFor } from "../agents/think/model";
import { jsonResponse, noStore } from "../http/responses";
import { log } from "../log/logger";
import { BadRequest, toCallOptions } from "./request";
import { completionBody, completionMeta, completionStream } from "./response";

function openAIError(message: string, status: number) {
  return jsonResponse(
    { error: { message, type: "invalid_request_error" } },
    { status }
  );
}

/**
 * POST LLM_CHAT_COMPLETIONS_ROUTE: an OpenAI Chat Completions call on the
 * user's own model. Tools have no `execute`, so tool calls go back to the
 * client, which runs them and sends the results in its next request.
 */
export async function handleChatCompletions(
  request: Request,
  settings: Settings,
  env: Env
) {
  if (request.method !== "POST") {
    return openAIError("Method not allowed", 405);
  }
  let call: ReturnType<typeof toCallOptions>;
  try {
    call = toCallOptions(await request.json());
  } catch (error) {
    if (!(error instanceof BadRequest || error instanceof SyntaxError)) {
      throw error;
    }
    log.warn("llm", "Rejected a chat completion request", {
      reason: String(error)
    });
    return openAIError(error.message, 400);
  }

  const model = languageModelFor(settings, env);
  const meta = completionMeta(settings.model);

  if (!call.stream) {
    const result = await generateText({ model, ...call.options });
    return jsonResponse(completionBody(meta, result));
  }

  const result = streamText({ model, ...call.options });
  const body = completionStream(
    meta,
    result.fullStream,
    call.includeUsage,
    (error) => log.error("llm", "Chat completion stream failed", error)
  );
  return new Response(body, {
    headers: noStore({ "Content-Type": "text/event-stream" })
  });
}
