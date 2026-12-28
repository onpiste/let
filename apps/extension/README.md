# Runlet browser extension

Runlet in your browser, in the spirit of OpenClaw:

- **Runlet can use this browser.** Ask Runlet anywhere (web, iPhone, Telegram, or
  the side panel) to read the page you have open, pull a table into a
  spreadsheet, or go and do something: open a site, click, type, fill a
  form, or hand over a whole multi-step task. Reading is free; anything
  that changes the browser asks you first (Settings → approvals in Runlet).
- **Runlet in the side panel.** The side panel is Runlet's own chat, with the
  same conversations, memory and tools as everywhere else.

## Use it

1. Build it from the repository root:

   ```bash
   bun install
   bun run --filter @runlet/extension build
   ```

   To use a local Runlet (`bun run dev`), copy `.env.example` to
   `.env.development`, set `VITE_RUNLET_URL=http://localhost:5173` and run
   `bun run --filter @runlet/extension dev` instead. `build` and `zip` read
   `.env.production`, so they never ship a local URL.

2. Open `chrome://extensions`, turn on Developer mode, choose **Load
   unpacked** and pick `apps/extension/dist`.
3. Open the side panel from the toolbar icon and press **Sign in with
   Google**. A sign-in window for your Runlet deployment opens; your Google
   account must be in the deployment's `ALLOWED_EMAILS`. From then on the
   extension stays linked to Runlet while Chrome is open.

## Make it yours

- `VITE_RUNLET_URL`: the Runlet deployment the extension signs in to. The default
  is the deployment in `apps/server/wrangler.jsonc`. Store builds take it
  from `.env.production`; set your own domain there.
- The deployment's `NATIVE_REDIRECT_URI` must not be empty, because that
  setting switches native sign-in on. The extension's
  `https://<id>.chromiumapp.org/callback` redirect is then accepted for any
  extension id.
- Name, icons and store text: `chrome-extension/public/`, `manifest.js` and
  `packages/i18n/locales/*/messages.json` (`app_metadata_*`).

## What changed from onpiste

The code came from the onpiste repository (a pnpm, Turbo and Biome monorepo
backed by onpiste.work). To fit Runlet:

- **Tooling**: its packages are Bun workspaces of this repository. Format,
  lint, typecheck, knip and tests run in the root `bun run check`. The
  extension's tsconfigs extend `@runlet/tsconfig/extension.json`. pnpm, Turbo,
  Biome, lefthook, its own CI templates and the marketing skills were
  removed. They are still in git history at commit `c3da462`.
- **Backend**: sign-in and all LLM calls go to Runlet (see `AGENTS.md`).
  onpiste.work's login page, tRPC client and token refresh are gone.
- **Removed**: PostHog analytics, the scheduler, Notion and Logseq sync,
  onpiste's e2e tests and its local log server.
- **Now Runlet's**: the model and keys (the extension's provider, per-agent
  model and speech-to-text settings are gone), voice input
  (`/chat/transcribe`) and logging (`bun run logs --source extension`).
- **Side panel replaced**: onpiste's panel (its own chat, Ask, Agent and
  Scraper modes, history, snippets, summaries, Chrome built-in AI) is now
  Runlet's chat. Its abilities became Runlet browser tools: reading a page (with
  YouTube transcripts), the table scraper, and the click, type and navigate
  steps. Ask mode, snippets and summaries are the side panel's page bar.
- **Removed later as duplicates of Runlet**: the Navigator and Planner agents
  (Runlet's chat runs the loop itself), the local MCP host that let other AI
  tools drive the browser, onpiste's chat history, favorites, plans, usage
  stats and cloud sync, and the unused UI components and i18n strings.
- **The onpiste.work site** became `apps/site`: Runlet's landing page, blog and
  legal pages. Its accounts, Stripe plans, dashboard and API are gone.
- **Renamed**: packages are `@runlet/extension-*`, the UI and prompt tags say
  Runlet. No `chrome.storage` key had "onpiste" in it, so existing data stays;
  only the floating button's saved position resets.
- **Fixes on the way**: the prompt-injection guardrail now also strips forged
  `onpiste_*` wrapper tags, not only the old `nano_*` ones. The scraper now reads tables
  whose rows and cells have no CSS classes (it used to find zero rows, or
  keep only the last column). The i18n build no longer rewrites `lib/i18n.ts`, and formats the
  files it generates. Dead files that nothing imported were removed.

## Not done yet

- **Data migration from onpiste.work.** onpiste kept accounts, plans and
  credits, usage stats, cloud copies of extension settings and feedback in
  its D1 database. Its schema is in git history (`apps/extension/web/drizzle/`
  at commit `c3da462`). Runlet has none of these. The plan:
  1. Map onpiste users to Runlet users by Google account email (Runlet keys
     assistants by Google `sub`, `google:<id>`, so match on first sign-in).
  2. Decide what to keep. Plans and credits have no Runlet equivalent, since Runlet
     uses per-user model keys and `DAILY_MESSAGE_LIMIT`. Extension settings
     and custom commands could become per-user state in the Assistant
     Durable Object, behind new `AssistantRpc` callables.
  3. Export the D1 tables (`wrangler d1 export`) and import them on first
     sign-in or with a one-off script.
  4. Point onpiste.work at the Runlet deployment once nothing reads its data.
     Chat history and settings stored in the browser (`chrome.storage`) are
     unaffected: they stay in the user's browser.
- **Lint and strictness debt**: see the `apps/extension/**` override in
  `.oxlintrc.json` and `@runlet/tsconfig/extension.json`.
- **Parity**: the extension is a third client, separate from the web and iOS
  apps, with its own UI. Moving it onto Runlet's design and Runlet's chats (one
  history across web, iOS and the extension) is a follow-up.
- **One browser at a time**: a newer link (another Chrome profile or
  computer) replaces the older one.
