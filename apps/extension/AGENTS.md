# AGENTS.md — apps/extension

The Cot browser extension does two things (ADR 0006):

- **Cot drives this browser.** While signed in, the service worker keeps a
  WebSocket to the user's `BrowserLink` (apps/server/src/browser-link), so
  any Cot chat (web, iOS, Telegram, the side panel) can read pages, scrape
  tables, click, type and run whole browser tasks here.
- **Cot in the side panel.** The side panel is Cot's own chat (`@cot/chat`),
  the same conversations as everywhere else.

It came from the onpiste repository. Read the root `AGENTS.md` first; this
file adds what is specific to this folder.

## Layout

| Path                    | Package                      | What it is                                          |
| ----------------------- | ---------------------------- | --------------------------------------------------- |
| `chrome-extension/`     | `@cot/extension-background`  | Manifest, service worker, Cot link, page primitives |
| `pages/side-panel/`     | `@cot/extension-sidepanel`   | Cot's chat (`@cot/chat`) with a sign-in gate        |
| `pages/options/`        | `@cot/extension-options`     | The options page                                    |
| `packages/storage/`     | `@cot/extension-storage`     | chrome.storage stores, Cot sign-in, the Cot model   |
| `packages/shared/`      | `@cot/extension-shared`      | Extension-only helpers (not `@cot/shared`)          |
| `packages/ui/`          | `@cot/extension-ui`          | shadcn-style components shared by the pages         |
| `packages/i18n/`        | `@cot/extension-i18n`        | `t()` and the locale files                          |
| `packages/logger/`      | `@cot/extension-logger`      | Logger; warnings and errors go to Cot's dev logs    |
| `packages/hmr/`         | `@cot/extension-hmr`         | Dev reload plugins for the Vite builds              |
| `packages/vite-config/` | `@cot/extension-vite-config` | Shared Vite config, `__DEV__` and `__COT_URL__`     |

Every folder above is a Bun workspace of the root monorepo; there is no
separate install or lockfile here.

## Commands

From the repository root:

| Command                                           | What it does                           |
| ------------------------------------------------- | -------------------------------------- |
| `bun run build`                                   | Builds Cot and the extension (`dist/`) |
| `bun run --filter @cot/extension build`           | Builds only the extension              |
| `bun run dev:extension`                           | Watch build with reload                |
| `bun run zip:extension`                           | Build and zip for the Chrome Web Store |
| `bun run --filter @cot/extension-background test` | The extension's Vitest tests           |
| `bun run check`                                   | Everything CI runs, extension included |

Load `apps/extension/dist` at `chrome://extensions` (Developer mode → Load
unpacked).

## How it talks to Cot

- `VITE_COT_URL` is the deployment, baked in at build time as
  `__COT_URL__`. It defaults to the deployment in
  `apps/server/wrangler.jsonc`. Each build reads only its own file: dev
  builds `apps/extension/.env.development` (git-ignored, see `.env.example`;
  `http://localhost:5173` with `bun run dev`), production builds (`build`,
  `zip`) the committed `.env.production`. A plain `.env` is not read.
- Sign-in is Cot's native flow (`NATIVE_AUTH_PARAMS` in `@cot/shared`) run
  through `chrome.identity.launchWebAuthFlow`, see
  `packages/storage/lib/services/authSyncService.ts`. The bearer token is
  kept in `chrome.storage.local` under `extension-auth`.
- **Cot link** (`chrome-extension/src/background/cot-link/`): `bridge.ts`
  opens `BROWSER_LINK_ROUTE` with the token as the second subprotocol,
  pings every 20 s (which also keeps the service worker alive) and
  reconnects with backoff; `operations.ts` runs each `BROWSER_LINK_OPS`
  operation with the page primitives the extension's agent uses;
  `table.ts` wraps the table scraper (`public/scraper-inject.js`).
  `posts.ts` serves the Feed tab, not a chat: it opens X or Xiaohongshu in a
  background tab, reads the posts with the site's collector in
  `post-pages.ts`, and closes the tab. A site that changes its pages is
  fixed in its collector.
- **Side panel** (`pages/side-panel/src/`): `cot-connection.ts` points
  `@cot/chat` at the deployment, with the bearer token on HTTP and a fresh
  `SocketTicket` on each socket connect (an extension page can't send
  Cot's cookie on a WebSocket). Voice input, approvals and history come
  with `@cot/chat`.
- **Ask mode** (onpiste's page summary and ask, `pages/side-panel/src/use-page-ask.ts`):
  the page bar above the composer has "Ask this page" (with a tab picker),
  Summarize and the user's snippets. These read the tabs in the service
  worker (`background/page-content.ts`, a video's transcript or the page
  as markdown) and send their text with the message, marked `pageAsk`
  (`packages/shared/src/page-ask.ts`). Cot answers such a turn from that
  text in one reply with no tools (`apps/server/src/agents/think/chat.ts`),
  and it is saved like any other chat. Snippets (`@command` prompts) and
  the summary prompt, per-site prompts and auto-summary on its Page
  summaries tab. Auto-summary (`use-auto-summary.ts`)
  keeps one chat per page, as onpiste did: a page seen for the first time
  is summarized in a new chat (`newChat` on `ChatHost.outgoing`), and
  coming back to it reopens that chat (`ChatHost.openChat`, remembered in
  `page-chats.ts`).
- There is no agent in the extension: Cot's own chat runs the loop and
  calls the step tools above one at a time. Page text it reads passes the
  prompt-injection guardrail (`background/services/guardrails/`) first.
- **Options page** (`pages/options/`): only settings about this browser,
  in Cot's colours (`cot-theme.css`): Page summaries, Snippets, Browser
  control (highlights, start page, site firewall). Model,
  reply language and the rest are Cot settings, linked from its menu.
  Light or dark follows the chat's theme button (`applyTheme` in
  `packages/shared/lib/theme.ts`).
- `@cot/extension-logger` sends warnings and errors to `DEV_LOG_ROUTES.ingest`
  as source `extension` when the deployment has `DEV_LOGS` on
  (`bun run logs --source extension`). Debug and info stay in the console,
  since they can hold page and chat text.
- Import Cot's contract from `@cot/shared`; never import server code (lint
  enforces this).

## Rules for this folder

- The root rules apply. One exception, for now: the lint override for
  `apps/extension/**` in `.oxlintrc.json` lists rules this imported code
  still breaks. It only shrinks. When you touch a file, fix what you can, and
  when a rule has no findings left, delete its line.
- TypeScript uses `@cot/tsconfig/extension.json`, which relaxes a few strict
  checks. The same rule applies: delete a relaxation once the code passes it.
- Log through `@cot/extension-logger` (`createLogger`), not `console.log`.
- `packages/i18n/locales/*/messages.json` are the source strings. Keys follow
  `component_category_action_state` with prefixes `bg_`, `exec_`, `act_`,
  `errors_`, `options_`, `chat_`. Use `t("key", [subs])` from
  `@cot/extension-i18n`.
