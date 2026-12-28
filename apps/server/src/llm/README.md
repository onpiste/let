# LLM route

An OpenAI-compatible Chat Completions endpoint
(`LLM_CHAT_COMPLETIONS_ROUTE` in `@runlet/shared`) that runs on the signed-in
user's own model, the one chosen in Settings → Model. Clients that already
speak the OpenAI API point their SDK at it instead of at a provider. The
browser extension (`apps/extension`) does this for page summaries, chat,
ask, the scraper and browser actions.

- `route.ts`: auth is done by the router (session cookie or the bearer token
  from `AUTH_ROUTES.token`). This file runs `generateText` or `streamText`
  with the AI SDK model from `languageModelFor`.
- `request.ts`: OpenAI messages, tools and options mapped to AI SDK ones.
  Tools have no `execute`, so tool calls return to the client, which runs
  them and sends the results back, as with OpenAI.
- `response.ts`: results mapped back to a `chat.completion` body or to
  `chat.completion.chunk` server-sent events.

The request's `model` is ignored. The user's model, and the API key
they set for it, decide. Calls are not counted against `DAILY_MESSAGE_LIMIT`
yet: an extension task makes many calls per user request.
