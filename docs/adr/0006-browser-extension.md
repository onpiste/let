# ADR 0006: The browser extension is a Runlet client and a Runlet tool

- Status: accepted
- Date: 2026-11-28

## Context

`apps/extension` came from onpiste, a standalone Chrome extension with its
own backend (onpiste.work), side-panel UI, models and keys. We want what
OpenClaw-style assistants offer: the assistant can use the user's real,
signed-in browser, and the user can talk to the same assistant from the
browser's side panel. Constraints:

- Runlet's session cookie is `SameSite=Lax`, so Runlet's web app can't be
  embedded in an iframe in an extension page, and Chrome doesn't attach it
  to WebSockets opened from extension pages either (it does for `fetch`).
- Browsers can't set headers on a WebSocket.
- `assistant.ts` is at the 300-line limit, and a browser socket stays open
  for hours.

## Decision

1. **Runlet drives the browser through `BrowserLink`**, a Durable Object per
   user (`apps/server/src/browser-link/`). The extension's service worker
   holds one hibernatable WebSocket to it (`BROWSER_LINK_ROUTE`), sending
   its bearer token as the second subprotocol. Chats call
   `BrowserLink.call()` over Durable Object RPC; the extension runs the
   operation with the page primitives its own agent uses and returns the
   result. The contract (frames and `BROWSER_LINK_OPS`) is in
   `@runlet/shared/browser-link`.
2. **Browser tools are ordinary chat tools**, offered in every chat (web,
   iOS, Telegram) while a browser is connected. Reads (`browserState`,
   `browserReadPage`, `browserExtractTable`) run freely. Actions (navigate,
   click, type, keys, scroll, tabs) use `needsApproval`
   unless the user chose "Never ask", and are withheld from Telegram and
   scheduled turns like the other approval-gated tools.
3. **The side panel is Runlet's chat.** The chat UI moved from `apps/web` to
   `packages/chat` (`@runlet/chat`); both the web app and the side panel
   render it. A `configureConnection` call points it at another origin.
   The side panel authenticates HTTP with the bearer token, and each
   WebSocket (re)connect with a one-minute `SocketTicket` from
   `AUTH_ROUTES.ticket`, so long-lived tokens never appear in URLs.
4. **Everything the extension duplicated now comes from Runlet**: sign-in,
   the model and keys (through the OpenAI-compatible route), voice input,
   logs and the chat history. The onpiste side panel and its services were
   removed.

## Consequences

- A user signed in on the extension gets one assistant everywhere: a chat
  started on the phone can read or act in the browser, and the side panel
  shows the same chats.
- Actions in a real, signed-in browser are risky: prompt injection from a
  page could ask for them. Approvals are the guard; "Never ask" removes it,
  and its hint says so.
- One browser at a time: a new extension connection replaces the old one.
- New migration `v7` (`BrowserLink`).
- The onpiste backend is gone; its site became `apps/site` (ADR 0007), and
  its D1 data waits for migration (see `apps/extension/README.md`).
- Later, the extension's own Navigator/Planner agent (`browserTask`) and its
  local MCP host were removed: Runlet's chat runs the loop with the step tools,
  and other AI tools have no second way in.
