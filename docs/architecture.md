# Architecture

## Overview

```
                ┌───────────────────────── one Cloudflare Worker (runlet.us) ─────────────────────────┐
 Browser ──────►│ static assets (apps/web build)                                                      │
 (apps/web)     │                                                                                     │
       │        │ http/router.ts ── /auth/*  ──► auth/google.ts (session cookie)                      │
       │ WS/HTTP│                ── /chat/*  ──► Assistant DO   (Think)  ─┐ per account: google:<sub> │
       └───────►│                ── /pi/*    ──► PiAssistant DO (Pi)   ──┤ memory shared over RPC    │
 Telegram ─────►│                ── /messengers/telegram/* ──► TelegramRoutes DO ──► Assistant DO     │
 Email ────────►│ email handler ── <alias>@runlet.us ──► EmailAddresses DO ──► Assistant DO (inbox)   │
                │                                                                                     │
                │ tools/: Sandbox DO (container) · Dynamic Worker code runner · Browser Rendering      │
                └─────────────────────────────────────────────────────────────────────────────────────┘
```

## Layers and dependency direction

```
apps/web ──────┬──► packages/shared ◄─── apps/server
apps/extension ┘
apps/mobile ──► native Swift client; speaks the same HTTP/WebSocket contract
```

- **`packages/shared`** is the contract: route paths, the assistant endpoint, the
  `AssistantRpc` callable interface, server events, settings types and
  validation. Runtime-agnostic, no dependencies.
- **`apps/server`** implements the contract. `Assistant implements
AssistantRpc`, so a signature drift is a compile error.
- **Clients** (`apps/web` today) depend on the contract only. They reach the
  server over HTTP and the agent WebSocket, never by importing it.

Lint (`no-restricted-imports` overrides in `.oxlintrc.json`) enforces each
arrow; reversing one fails CI.

## Build and deploy unit

Code is split by workspace, but the web client and the Worker ship together
as **one Worker** so the SPA, `/auth/*` and the agent WebSockets share an
origin (the session cookie is `SameSite=Lax`, `HttpOnly`).

`apps/web/vite.config.ts` points the Cloudflare Vite plugin at
`apps/server/wrangler.jsonc`. One `vite build` produces `dist/client` (assets)
and `dist/cot_assistant` (Worker + generated `wrangler.json`), and
`wrangler deploy` in `apps/web` uploads both. In dev, the same plugin runs the
Worker in workerd behind Vite's dev server. See
[ADR 0001](adr/0001-monorepo-layout.md) for why.

If the client ever needs to deploy separately (e.g. a CDN, or a second web
app), give `apps/server` its own Vite config with only the Cloudflare plugin
and point `assets.directory` at the client's build output; nothing in the
source layout has to change.

## Adding a client

### Common steps

1. Create `apps/<name>` with a `package.json` named `@runlet/<name>` and a
   `tsconfig.json` extending a preset from `@runlet/tsconfig`.
2. Depend on `@runlet/shared` (`"@runlet/shared": "*"`) and import routes, RPC
   types and settings logic from it. Do not copy them.
3. Add a lint override in `.oxlintrc.json` for `apps/<name>/**` that bans
   `@runlet/server` and `cloudflare:*`, like the `apps/web/src/**` one.
4. Add an `AGENTS.md` for the workspace and a row to the layout table in the
   root `AGENTS.md`.
5. Add its build to CI (`bun run --filter @runlet/<name> build`).

### Browser extension (`apps/extension`)

See [ADR 0006](adr/0006-browser-extension.md) and
[apps/extension/AGENTS.md](../apps/extension/AGENTS.md).

- **A tool provider, like Desktop.** While signed in, the service worker
  holds a WebSocket to the user's `BrowserLink` Durable Object
  (`BROWSER_LINK_ROUTE`, bearer token as the second subprotocol). Chats get
  the browser tools while it is connected and call the extension over it;
  actions wait for approval.
- **A client, like web.** The side panel renders `@runlet/chat`
  (`packages/chat`, shared with `apps/web`), configured with the
  deployment's origin, the bearer token for HTTP and a one-minute
  `SocketTicket` (`AUTH_ROUTES.ticket`) for each socket, because an
  extension page can't send Runlet's cookie or headers on a WebSocket.
- Sign-in is the native flow (below, under iOS) through
  `chrome.identity.launchWebAuthFlow`, redirecting to
  `https://<extension-id>.chromiumapp.org/callback`.
- The extension has no agent of its own: Runlet's chat calls its step tools
  (read, click, type, navigate) over BrowserLink. Its logs go to
  `DEV_LOG_ROUTES.ingest` as source `extension`. The deployment URL is a
  build-time setting, `VITE_RUNLET_URL`.

### Desktop (`apps/desktop`)

- An Electron tray app (a Bun workspace, bundled with electron-vite) that
  imports `@runlet/shared`. It is both a client and a tool provider: it signs in
  like the iOS app (PKCE, bearer token) but with a loopback redirect
  `http://127.0.0.1:<port>/callback`, which `apps/server/src/auth/native.ts`
  accepts whenever native sign-in is enabled.
- It runs an MCP server on loopback, exposes it through a Cloudflare Tunnel
  and registers the URL with `addMcp`/`removeMcp` over the agent WebSocket
  (`{type:"rpc"}` frames, as in `apps/mobile`). Runlet then treats it like any
  other per-user MCP server, so no web or iOS change is needed.
- What the assistant may do is a local policy on the device, never settable
  from a tool call. See [apps/desktop/README.md](../apps/desktop/README.md).

### iOS (`apps/mobile`)

- A native SwiftUI app, not a Bun workspace: it can't import `@runlet/shared`,
  so the few types it needs (`User`, settings) are mirrored
  by hand in Swift and must change together with the contract. It reaches the
  server only over HTTP and the agent WebSocket, like the web client.
- Sign-in is the native flow: `ASWebAuthenticationSession` → `/auth/login`
  with a PKCE challenge → `cot://auth/callback?code=…` → `POST /auth/token`,
  which returns a bearer token (`NATIVE_AUTH_PARAMS` in `@runlet/shared`,
  `apps/server/src/auth/native.ts`). The token is sent as
  `Authorization: Bearer` on HTTP and on the WebSocket upgrade;
  `getUserFromRequest` accepts it.
- Chat and settings use the Agents SDK WebSocket protocol directly
  (`cf_agent_*` chat frames, `{type:"rpc"}` for `AssistantRpc`). See
  [apps/mobile/README.md](../apps/mobile/README.md).

## Chats

Each signed-in account has one `Assistant` Durable Object, and each of its
conversations is a `Chat` agent: a Think facet of the assistant with its own
SQLite (see [ADR 0003](adr/0003-one-agent-per-chat.md)).

```
client ── /chat ──────────────► Assistant   callables, notices, MCP state, catalog
       └─ /chat/sub/chat/<id> ─► Chat <id>   messages, turns, resumable stream
                                    │  ChatServices (DO RPC): settings + prompt,
                                    └─ memory, reminders, Gemini, inbox, MCP
```

- A client keeps two sockets: the assistant's (`AssistantRpc`, notices) and
  the open chat's (`chatSocketPath` in `@runlet/shared`). Switching chats only
  swaps the second; a reply keeps running on the server and resumes when the
  chat is opened again. `ChatSummary.running` marks it in the history list.
- Before each turn the chat asks the assistant for its settings, system
  prompt, usage-limit verdict and MCP tools (`ChatServices.turn`); after it,
  the chat reports its messages, which update the catalog, the title and the
  search index.
- Messages sent in quick succession get one reply. Those written while the
  assistant is busy wait in the client and go out in one request when the
  turn ends (`takeBatch` in `@runlet/shared`). Each also calls
  `ChatRpc.withdrawReply`, which ends the turn at once if the reply has
  neither said anything nor used a tool, and otherwise after the tools it
  is running, so the messages go on from their results. The server decides
  that (`reply-withdrawal.ts`), as a client learns of a tool run too late.
- Telegram, reminders and Deep Research stay on the assistant. Telegram
  writes into the chat last written in; a research report goes to the chat
  that started it.

## Feed

The Feed tab (`apps/server/src/feed`) runs on the assistant, not in a chat:
a schedule fires `runFeed`, which waits for a moment without chatting,
has the user's model choose topics from what it knows of them (once a day),
searches those, has the model pick and sum up what it found, and stores the stories in the assistant's SQLite. Clients page through them with
`listFeed` and follow `feed` events. Details in its
[README](../apps/server/src/feed/README.md).

## Adding server capabilities

See [apps/server/AGENTS.md](../apps/server/AGENTS.md): tools go in
`src/tools`, channels in `src/integrations`, callables in `AssistantRpc`
first, new Durable Objects need a migration.
