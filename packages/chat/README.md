# @cot/chat

Cot's chat UI: the chat page, its history, composer, voice input, tool
chips and approvals, and the styles they use. The web app (`apps/web`) and
the browser extension's side panel (`apps/extension/pages/side-panel`) both
render it, so the two look and behave the same.

- `src/chat/`: the page and its components (`chat-page.tsx` is the entry;
  navigation to settings, tasks and the inbox comes in as callbacks).
- `src/lib/`: what the chat needs to talk to Cot (RPC helpers, dev logs,
  attachments, transcription, web push).
- `src/lib/connection.ts`: where Cot is. The web app is served by Cot and
  uses the defaults. Another host calls `configureConnection` once with
  Cot's origin, HTTP headers (a bearer token) and a socket query (a fresh
  `SocketTicket` per connect).
- `src/styles/`: tokens, layout and chat styles. Hosts import them in the
  order `apps/web/src/styles/index.css` does, and add `@source` for this
  folder so Tailwind sees its classes.

It is a client package: it reaches the server only over HTTP and
WebSockets, through `@cot/shared`.
