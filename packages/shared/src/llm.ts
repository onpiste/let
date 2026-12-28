/**
 * An OpenAI-compatible Chat Completions endpoint that runs on the signed-in
 * user's own model (Settings → Model), so clients that already speak the
 * OpenAI API, such as the browser extension, can use Runlet as their LLM.
 *
 * Point an OpenAI SDK's `baseURL` at `LLM_BASE_PATH` on the deployment and
 * pass the bearer token from `AUTH_ROUTES.token` as its API key. The
 * request's `model` is ignored: the user's settings decide. Supported:
 * text and image messages, function tools, `tool_choice`, streaming
 * (with `stream_options.include_usage`), `temperature`, `top_p`,
 * `max_tokens` and JSON `response_format` (as an instruction).
 */
export const LLM_BASE_PATH = "/chat/llm/v1";

export const LLM_CHAT_COMPLETIONS_ROUTE = `${LLM_BASE_PATH}/chat/completions`;
