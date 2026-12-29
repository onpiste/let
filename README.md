# Cot — your own AI assistant, in an afternoon

Cot is a **template for building a personal AI assistant** in the spirit of
Muse and [OpenClaw](https://github.com/openclaw/openclaw):
an assistant that knows you, remembers what matters, reminds you of things and
meets you where you already are (web, Telegram, …). Fork it, give it a name and
a domain, and deploy it for yourself, your family or a small business.

It runs entirely on Cloudflare (one Worker plus Durable Objects), so there are
no servers to operate, the free tier goes a long way, and every signed-in
account gets its own isolated assistant with its own chat history, memory,
reminders and settings.

**Who it is for**

- **Individuals** who want a private assistant they own, with their data in
  their own Cloudflare account and their choice of model.
- **Small and medium businesses** that want a branded assistant for their team
  (or a handful of customers): allow-list who can sign in, add the company's
  own tools and MCP servers, and connect the channels people already use.
- **Developers** who want a clean, strict, well-structured starting point for
  an agent product instead of a demo script.

**What you get out of the box**

One assistant, two agent harnesses working together; there is nothing to pick:

- **Think** ([`@cloudflare/think`](https://github.com/cloudflare/agents/tree/main/docs/think)), which chats, runs the agentic loop, stores the conversation and resumes interrupted turns
- **Pi** ([`@mariozechner/pi-agent-core`](https://www.npmjs.com/package/@mariozechner/pi-agent-core)), the coding agent: Think hands programming jobs to it through the `codeTask` tool (after you approve) and it works in the Linux sandbox on Workers AI

Attach local files with the paperclip: text, code and CSV files are read inline by any model; images and PDFs need a model that accepts them. Up to 1 MB per message.

Features:

- **Chat** with streaming replies (Workers AI, no third-party API key)
- **Four tabs** under the message box, on web and iOS: Chat, Feed, Mail and Tasks, with a dot for new stories and the number of unread emails
- **Persona**: give the assistant a name, an avatar (an emoji or a couple of letters) and a reply style (balanced, concise, friendly or professional): tap its avatar at the top of the chat, then the pencil. The new-chat screen greets you as that assistant and offers to continue your last conversation in one tap, so starting afresh never loses the thread
- **Behind the avatar**: tap the assistant's avatar for everything about the assistant itself: what waits for your approval, its scheduled tasks and mail, Deep Research runs, what it thought and did for each reply (kept out of the chat), and its permissions, skills, knowledge base, apps and connectors. The number on the avatar counts unread mail and approvals
- **Your data**: Account → Export gives every chat, archived ones too, as one readable Markdown file (served at `/chat/export/chats`), Download gives every chat, memory, skill and setting as one JSON file (API keys left out, served at `/chat/export`), and Delete account erases it all: chats, memories, skills, settings, scheduled tasks, connected apps, the Telegram bot, the email address and the knowledge base
- **Message tools**: under each message, reply, copy (rich text on the web), edit (text and attachments) or regenerate any reply (hold or use the chevron to regenerate with another model, this once), step between versions (‹ 2/3 ›) after an edit or a regenerate, read a reply aloud or share it. A failed reply says why in the chat with a Retry button; a reply cut off at the length limit gets a Continue button; Esc in the message box stops a running reply. Paste or drop files and screenshots to attach them; each chat keeps its unsent draft. Find in the open chat with the magnifier (⌘F), and pick a model for one chat from the pill above it (any provider you gave a key for). On the web, ⌘⇧O starts a new chat, ⌘K searches the history and ↑ in the empty box edits your last message (Ctrl on Windows and Linux)
- **Link previews**: a link you send, or one in a reply, gets a card under the message with the page's picture, title, description and site, read from its Open Graph tags by the Worker (`/chat/link-preview`, cached for a day) on web and iOS. A reply that cites more than three sources gets no cards, so they don't bury the answer
- **Artifacts**: ask for something to look at or use (a small app or game, a calculator, a chart, a diagram, a designed report) and the assistant makes it with the `createArtifact` tool. It appears in the chat as a card with a live preview; open it full screen or download it as an `.html`, `.svg` or `.md` file. Ask for a change and the new version joins the same artifact: every card of it steps through the versions with ‹ 2/3 ›. Pages run walled off from your account: an iframe without `allow-same-origin` on the web, a sandboxed extension page in the browser extension, and an isolated web view on iOS; scripts from public CDNs work. On Telegram the artifact arrives as a file (and is in the chat in the app)
- **Sign in with Google**: each account gets its own Durable Object (chat history, memory, reminders). Only emails in `ALLOWED_EMAILS` can sign in, and the Worker — not the browser — picks which assistant a request reaches
- **Long-term memory**: the assistant saves facts about you (`remember` / `forget` tools in SQLite) and uses them in later chats. The memories live in the Think assistant
- **Main chat and topic chats**: every account has one main chat, a single running conversation for everything, which the app opens on and Telegram talks into. **New chat** starts a separate one for something specific; the first row of the history drawer goes back to the main chat, and a topic chat you used within the last hour reopens where you left it. The main chat never has to be restarted: the model sees its recent part (about 60k tokens) and looks up older messages with `searchChats`
- **Chat history**: every conversation is saved; the clock icon at the top left (or a swipe from the left edge on iOS) opens a drawer where you can search them by keyword, open, pin, rename, archive, export as Markdown or delete one (several at once with Select; a delete can be undone for a few seconds), or start a new one. The main chat leads the list and always stays, pinned chats come next and archived ones wait under "Archived chats"; opening a search result finds its words in the chat. Each conversation is its own agent, so you can switch chats (or start several) while the assistant is still answering: the reply keeps running on the server, the drawer marks it "Answering…", and it is there when you come back. The assistant can also search earlier chats (`searchChats` / `readChat`, a full-text index in SQLite) when you refer to something discussed before
- **Mail** (a tab under the message box, `/inbox`): mail sent or forwarded to the assistant's own address (see the email settings). The assistant sorts each one (needs action / FYI / low priority) with a one-line summary; open one to read it, archive it, or press **Ask Cot** to start a chat in which the assistant reads it and says what to do. **Mark all read** clears the badge in one tap. A new-mail toast, browser notification or iOS push opens the email directly. Ask the assistant to reply or write an email and it sends it from that address, under your name, after you approve the full draft in the chat (needs Email Sending on for the domain, see `apps/server/src/integrations/email/README.md`)
- **Feed** (the tab beside Chat, `/feed`): nothing to set up. Open it once and the assistant explores for you: it chooses topics from your memories, chats and the stories you liked or hid, some of them new ground, looks for news a few times a day at moments you aren't chatting, and sums up what suits you. The thumb and the cross teach it your taste, and **Ask Cot** starts a chat about a story. To steer it, just say so in any chat: "follow Formula 1", "no more crypto", "more research, no gossip", or a site's address to follow its RSS feed. A dot on the tab marks new stories. It pauses after a week unread. See `apps/server/src/feed/README.md`
- **Tasks** (a tab under the message box, `/tasks`): every scheduled reminder by a short title the assistant gives it (the full instruction stays out of the list), with pause, resume and delete buttons. Change one in words: press Edit (or just ask in chat) and say e.g. "move it to 9am"
- **Scheduled tasks**: "remind me in 10 minutes to…" or "every morning at 8, tell me the weather" schedules a task. When it fires, the assistant carries it out as a turn of its own in a separate "Scheduled tasks" chat (marked ⏰ in the history list, so a task never lands in the middle of the conversation you are having), with its tools (search, MCP, …; tools that need approval are left out, since nobody is there to approve), and sends you the result as an in-app toast, a push notification in the browser and on the iOS app even when they're closed (once set up, see [Web Push](#web-push) and [iOS push notifications](#ios-push-notifications)) and, if you connected a bot, a Telegram message
- **Telegram, with your own bot**: paste a @BotFather token in settings and chat with the same Think assistant (your main chat, same memory and reminders) from Telegram. Only you — the account that claims the bot with Start — reach the assistant, in one-to-one chats
- **Settings page** (gear icon at the foot of the history drawer, `/settings`), saved per account:
  - **Assistant**: reply language, persona (replaces the opening of the system prompt; tool guidance stays fixed) and custom instructions, also changeable by asking in chat (`updatePersona`, approved in the chat), used by the assistant
  - **Model**: Workers AI (default), OpenAI, Anthropic, Google or DeepSeek with your own API key, and the model id. Keys are stored in your assistant's Durable Object and only the last four characters are ever sent back to the browser. For Workers AI, pick from a list of open models (Kimi, gpt-oss, GLM, Llama, Gemma, Qwen…) or type any model id. Applies to chat and Telegram; the coding agent stays on Workers AI
  - **Skills**: write reusable instructions (name, when to use it, Markdown body). The assistant sees only names and descriptions, and loads a skill's full text with `useSkill` when a request fits. Stored per account
  - **Connectors (MCP servers)**: pick a popular one or add remote MCP servers by URL, including ones that need OAuth (a popup opens; the callback returns through `/chat/mcp-callback`, so it reaches only your own assistant). Their tools are available in every Think chat. Calls that only read run on their own; anything that may write (by the server's MCP annotations, else the tool's name) waits for your approval unless approvals are set to "Never ask", and is refused in Telegram and scheduled turns
  - **Integrations**: Google account, and your Telegram bot (connect with its token, claim, disconnect)
- A calm, minimal chat UI with light and dark mode that works on mobile

## Make it yours

Cot is meant to be forked and changed. The usual first steps:

1. **Name and brand.** Change the default assistant name in
   `packages/shared/src/settings.ts` (`DEFAULT_SETTINGS`), the page title in
   `apps/web/index.html`, and the theme in `apps/web/src/styles/`. The default
   persona lives in `apps/server/src/agents/common/prompt.ts`.
   **Public pages.** Visitors who aren't signed in see a landing page at
   `/`, with a blog, privacy, terms and cookie pages (`apps/site`, static HTML built
   with Astro and served by the same Worker). Change the wording and links
   in `apps/site/src/site.ts` and `src/pages/`, review the privacy and terms
   pages for your situation, and write posts as Markdown in
   `apps/site/src/content/blog/`. The sitemap, RSS feed, robots.txt and
   search-engine metadata follow automatically. To add Google Tag Manager,
   set `PUBLIC_GTM_ID` when building (in CI, the `PUBLIC_GTM_ID` repository
   variable); without it the pages load no third-party scripts.
2. **Domain and Worker name.** Set `name` and `routes` in
   `apps/server/wrangler.jsonc` (this repo uses `runlet.us`), then run
   `npm run types`. Update the Google OAuth redirect URIs to match.
3. **Who can sign in.** `ALLOWED_EMAILS` is the allow-list: just you, your
   family, or your team.
4. **Model.** Workers AI works with no extra key; each user can switch to
   OpenAI, Anthropic, Google or DeepSeek with their own key in **Settings → Model**.
   When a Workers AI model is out of capacity (error 3040), the turn moves on
   to the models in `WORKERS_AI_FALLBACKS`
   (`apps/server/src/agents/think/model-fallback.ts`) instead of failing.
   **Usage limits** keep a shared deployment's bill in check. They are `vars`
   in `apps/server/wrangler.jsonc` (`"0"` turns one off):
   - `DAILY_MESSAGE_LIMIT` (default 500) and `MINUTE_MESSAGE_LIMIT`
     (default 20): messages per account
     assistants and Telegram; the day resets at 00:00 UTC. Turns on a
     user's own API key don't count.
   - `MAX_REMINDERS` (default 50): scheduled reminders per assistant.

   **OpenAI-compatible route.** `LLM_BASE_PATH` (`/chat/llm/v1`) serves
   Chat Completions on each user's own model, with their bearer token as the
   API key, for tools that speak the OpenAI API. Build the browser extension
   with `VITE_COT_URL` in `apps/extension/.env.production` set to your
   domain (see `apps/extension/README.md`).

   **Web search.** Every user, whatever model they chat with, gets
   `searchWeb`, which sends the query to [Keenable](https://keenable.ai) and
   gives the model the matching pages. It works with no key, under an hourly
   limit per IP address that Workers share with other traffic, so for real
   use create a free key and run `bunx wrangler secret put
KEENABLE_API_KEY` from `apps/server`. When Keenable fails or finds
   nothing, Google Search grounding through Gemini (set up below) answers
   instead, if there is a key for it. Set `KEENABLE_API_URL` to `""` in
   `apps/server/wrangler.jsonc` to search with Gemini alone.

   **Deep Research.** `deepResearch` starts Gemini's Deep Research agent,
   which runs for several minutes and posts a cited report into the chat,
   with a notification. It and the Gemini searches call the
   Gemini REST API with plain `fetch`, always through Cloudflare AI
   Gateway, never straight to Google. The deployment pays:
   1. Create an AI Gateway, store your Google AI Studio key in it (or use
      unified billing) and turn on authentication.
   2. Set its name as `AI_GATEWAY_ID` in `apps/server/wrangler.jsonc`.
   3. `bunx wrangler secret put CF_AIG_TOKEN` with the gateway's token.

   `DAILY_SEARCH_LIMIT` (default 100) and `DAILY_RESEARCH_LIMIT` (default 3) cap each account per UTC day. A user who saves their own Google key
   in **Settings** has it sent through the gateway instead, without
   limits. With no gateway, or no token and no user key, `deepResearch`
   doesn't appear. Keenable searches count towards `DAILY_SEARCH_LIMIT`;
   past it, a user's own Google key takes over. The model and agent ids are
   the `GEMINI_SEARCH_MODEL` and `GEMINI_RESEARCH_AGENT` `vars`; bump the
   agent id when Google ships a new preview.

   The feed searches with the same Gemini access, in the background only up
   to half of `DAILY_SEARCH_LIMIT`. Without a key it reads `FEED_NEWS_URL`,
   an RSS search with `{query}` in its address. The default, Bing News, is
   licensed for personal, non-commercial use only: a business should put a
   source it may use there, or `""` to rely on Gemini alone.

   Each turn makes at most 10 tool-call rounds, and an account's sandbox
   container stops after 2 minutes without a command. Rate limits on the
   public paths (`/auth/*`, `/messengers/*`) and billing alerts are set in
   the Cloudflare dashboard.

   **Approvals.** Each user picks, behind the assistant's avatar, whether
   sandbox commands and file writes wait for a click: _Ask every time_,
   _Auto_ (the default: routine work runs by itself; destructive, privileged
   or out-of-workspace calls still ask) or _Never ask_. The choice is saved as
   soon as it is picked. The default is
   `approvalMode` in `DEFAULT_SETTINGS` (`packages/shared/src/settings.ts`). The rules live in
   `packages/shared/src/approval.ts`; tune them there for your deployment.
   Telegram never runs these tools, since it has no approve button.

5. **Skills, tools and connectors.** Users write their own skills in
   **Settings → Skills**. Add a tool group in
   `apps/server/src/agents/think/tools/`, or connect an MCP server from
   **Settings → Connectors** without writing code; edit the one-tap list in
   `packages/shared/src/connectors.ts` (and the copy in
   `apps/mobile/Cot/Settings/McpSection.swift`).

   **Knowledge base.** Each user uploads their own documents (PDF, Word,
   Excel, text, Markdown, CSV, HTML, images; up to 4 MB each) in
   **Settings → Knowledge base**, and the assistant searches them with the
   `searchKnowledge` tool. Every account gets its own AI Search instance
   with built-in storage, created on the first upload, so there's nothing
   to set up. For material everyone should see (company docs, industry
   references), create an AI Search instance named `cot-knowledge` in the
   `default` namespace in the Cloudflare dashboard and add files there; set
   `KNOWLEDGE_SHARED_INSTANCE` in `wrangler.jsonc` to use another name, or
   to `""` to turn the shared library off. See
   `apps/server/src/knowledge/README.md`.

   **Apps (one tap).** With a [Composio](https://composio.dev) project key
   (`bunx wrangler secret put COMPOSIO_API_KEY`), **Settings → Apps** lets
   each user connect Gmail, Google Calendar, Drive, Docs, Sheets, Notion,
   Slack, GitHub and Linear with one sign-in each, using Composio's OAuth
   apps, so you don't register or verify your own. Their tools reach the
   assistant over one MCP server per user. Tool calls and tokens go through
   Composio's cloud; without the key the section is hidden. Edit the list
   in `packages/shared/src/apps.ts`; see
   [the integration's README](apps/server/src/integrations/composio/README.md).

6. **Channels.** Telegram is the reference integration
   (`apps/server/src/integrations/telegram/`); new messengers follow the same
   shape. The iOS app (`apps/mobile`) wraps the web app; set its bundle id,
   domain and URL scheme as in [apps/mobile/README.md](apps/mobile/README.md).
   New clients go in `apps/`, see
   [docs/architecture.md](docs/architecture.md#adding-a-client).

7. **Logs.** The Worker, web app, iOS app, builds and CI all log one JSON
   format into Workers Logs; `bun run logs` reads them (any coding agent can,
   see [the dev-logs skill](.agents/skills/dev-logs/SKILL.md)). Developer
   mode, `DEV_LOGS: "on"` in `apps/server/wrangler.jsonc`, adds debug/info
   lines and the apps' own logs; set it to `""` to keep only warnings and
   errors. Reading needs a `CLOUDFLARE_API_TOKEN` with Workers
   Observability access; build and CI failures are sent with the
   `DEV_LOGS_TOKEN` secret (`bunx wrangler secret put DEV_LOGS_TOKEN`, and
   the same value as a GitHub Actions secret).

Before committing, read [AGENTS.md](AGENTS.md): `npm run check` and
`npm run build` must pass, and AI coding agents follow the same rules.

## Google sign-in setup

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type **Web application** (configure the OAuth consent screen first if asked).
2. Add these **Authorized redirect URIs**:
   - `http://localhost:5173/auth/callback`
   - `https://runlet.us/auth/callback` (the custom domain in `apps/server/wrangler.jsonc`)
3. Copy `apps/server/.dev.vars.example` to `apps/server/.dev.vars` and fill in the client ID and secret, a random `SESSION_SECRET` (`openssl rand -base64 32`) and your email in `ALLOWED_EMAILS`.

The Pi coding agent calls Workers AI over REST, so it also needs `CLOUDFLARE_API_KEY` (an API token with Workers AI access) and your account id in `vars.CLOUDFLARE_ACCOUNT_ID` in `apps/server/wrangler.jsonc`.

## Telegram setup

Each user brings their own bot; the deployment needs no Telegram configuration.

1. In Telegram, message [@BotFather](https://t.me/BotFather), send `/newbot` and copy the token.
2. In the deployed app, open **Settings → Integrations → Telegram**, paste the token and click **Connect**. Your assistant stores the token, generates a webhook secret and points the bot at `https://<your-worker>/messengers/telegram/<random id>/webhook`.
3. Click **Open @your_bot and press Start**. The Telegram account that presses Start with that link becomes the bot's owner; everyone else gets "This is a private assistant."

Telegram only delivers webhooks to public `https://` URLs, so a bot connected from `http://localhost` is saved without a webhook; connect it from the deployed Worker. Telegram talks to the Think assistant, which can hand coding jobs to Pi (these need approval in the app, so Telegram turns skip them). `TELEGRAM_API_BASE_URL` in `apps/server/wrangler.jsonc` can point at a self-hosted Bot API server.

## Web Push

Without this, the web app notifies only while a tab is open. With a VAPID
key pair the Worker pushes reminders and new mail to every browser that
allowed notifications, even with the tab closed. Optional; nothing breaks
without it.

1. Make a key pair: `cd apps/server && bun run web-push-keys`.
2. Put the public key in `WEB_PUSH_PUBLIC_KEY` in `apps/server/wrangler.jsonc`,
   and set `WEB_PUSH_SUBJECT` to your origin (`https://<your domain>`) or a
   `mailto:` address.
3. Store the private key as a secret (not a dashboard Text variable, which the
   next deploy removes): `bunx wrangler secret put WEB_PUSH_PRIVATE_KEY`.

The browser asks for permission on the first message. On iPhone and iPad,
Safari only delivers Web Push to a site added to the Home Screen; the iOS
app uses APNs instead.

## Use your own computer

Install [Cot Desktop](apps/desktop/README.md) on a laptop. It signs in to your
account, opens a Cloudflare Tunnel and registers itself as an MCP server, so
the assistant can use your calendar, files and command-line tools (ffmpeg,
Claude Code, Codex, Pi) from the web app, iOS or Telegram. No deployment
change is needed beyond `NATIVE_REDIRECT_URI`, which already enables native
sign-in.

[Picot](apps/picot/README.md), the desktop app for the Pi coding agent, does
the same from Settings → Cot. Both run the same code,
[`@cot/desktop-link`](packages/desktop-link/README.md). Forks set Picot's
default deployment with `PICOT_COT_ORIGIN` at build time.

## iOS app

`apps/mobile` is a native SwiftUI app (iOS 17+): system Google sign-in,
streaming chat with tools and approvals, settings, and haptics, talking to the
same Worker as the web app. On a Mac with Xcode:

```bash
brew install xcodegen
cd apps/mobile && xcodegen generate && open Cot.xcodeproj
```

Details, and how to make it yours, in
[apps/mobile/README.md](apps/mobile/README.md).

### iOS push notifications

Without this, reminders and new-mail notices reach the phone only while the
app is still connected. With an APNs key the Worker pushes them, so they
arrive even when the app is closed. Optional; nothing breaks without it.

1. On [developer.apple.com](https://developer.apple.com/account/resources/authkeys/list)
   → **Keys** → **+**, tick **Apple Push Notifications service (APNs)** and
   download the `.p8` file (only once). Note its **Key ID**.
2. Under **Identifiers**, open your app's App ID and turn on **Push
   Notifications**. If the TestFlight workflow signs manually, make a new
   provisioning profile afterwards and update `IOS_PROVISIONING_PROFILE`
   (see [apps/mobile/README.md](apps/mobile/README.md#push-notifications)).
3. In `apps/server/wrangler.jsonc`, set `APNS_KEY_ID`, `APNS_TEAM_ID` (from
   **Membership**) and `APNS_TOPIC` (the app's bundle id), and store the key:
   `cd apps/server && bunx wrangler secret put APNS_KEY < AuthKey_XXXX.p8`.

## Run locally

```bash
bun install               # all workspaces; also installs the pre-commit hook
bunx wrangler login        # or set CLOUDFLARE_API_TOKEN (Workers AI has no local simulator)
bun run dev               # http://localhost:5173
bun run check             # format + lint + typecheck + knip (dead code), as in CI
```

## Deploy

Secrets are read from `apps/server/wrangler.jsonc`, so set them from there:

```bash
cd apps/server
bunx wrangler secret put GOOGLE_CLIENT_ID
bunx wrangler secret put GOOGLE_CLIENT_SECRET
bunx wrangler secret put SESSION_SECRET
bunx wrangler secret put ALLOWED_EMAILS
bunx wrangler secret put CLOUDFLARE_API_KEY
cd ../..
bun run deploy            # → https://runlet.us (also runs on every push to main)
bun run smoke             # check the deployment's public routes from outside
```

### After the deploy

Pushes to `main` go through a closed loop
([ADR 0005](docs/adr/0005-release-loop.md)): the Deploy workflow smoke-tests
the new version and rolls it back if that fails, and the Watch workflow
files production errors from the logs as GitHub issues (`prod-error`,
reopened as `regression` if a fixed one returns). To turn it on in a fork:

- `CLOUDFLARE_API_TOKEN` (repository secret, already needed to deploy) must
  also have _Workers Observability_ access, so Watch can read the logs.
- Optional: the `ALERT_WEBHOOK_URL` secret for Slack, Discord or Telegram
  alerts, the `FIX_AGENT_MENTION` variable (e.g. `@claude`) to hand new
  issues to a coding agent, and `AUTO_ROLLBACK` = `off` to keep a failed
  deploy live.

Details and runbooks are in the
[release-loop skill](.agents/skills/release-loop/SKILL.md).

## Structure

A Bun-workspaces monorepo. See [AGENTS.md](AGENTS.md) for conventions and
[docs/architecture.md](docs/architecture.md) for boundaries and how to add a
client (browser extension, iOS).

```
apps/server/               # @cot/server — Cloudflare Worker
  src/index.ts             #   entry: router + Durable Object exports
  src/http/                #   routes each request to the signed-in user's agent
  src/auth/                #   Google sign-in, signed session cookie, native-app tokens
  src/agents/think/        #   Think assistant: DO class, store, model, prompt, tools/
  src/agents/pi/           #   Pi coding agent: model + headless runner (no Durable Object)
  src/agents/common/       #   persona/memory prompt and reminders shared by both
  src/integrations/telegram/ # per-user Telegram bots
  src/integrations/apns/   #   iOS push notifications
  src/integrations/webpush/ #  browser push notifications (VAPID)
  src/knowledge/           #   knowledge base: per-user AI Search instances, upload/list routes, search
  src/tools/               #   sandbox (Container), code runner, browser
  wrangler.jsonc           #   bindings, Durable Objects, migrations
apps/mobile/               # native SwiftUI iOS app (XcodeGen, not a Bun workspace)
  project.yml              #   bundle id, server URL, URL scheme
  Cot/                     #   Core (auth, socket), Chat, Settings
apps/extension/            # @cot/extension — Cot in Chrome's side panel, and Cot driving the browser
  chrome-extension/        #   manifest + service worker (Cot link, page reading, DOM actions)
  pages/                   #   side panel and options page
  packages/                #   storage (Cot sign-in, settings), ui, i18n, logger
apps/site/                 # @cot/site — landing, blog, privacy, terms (static Astro, same Worker)
  src/site.ts              #   name, description, links, GTM container
  src/content/blog/        #   blog posts (Markdown)
apps/web/                  # @cot/web — React client (its Vite build also bundles the Worker)
  src/app.tsx              #   session state and page switching
  src/pages/chat/          #   chat page and its components
  src/pages/settings/      #   settings page, one file per card
  src/components/          #   shared UI
  src/lib/                 #   client-side API calls and helpers
  src/styles/              #   theme, split by area
packages/shared/           # @cot/shared — contract: routes, AssistantRpc, settings, types
packages/tsconfig/         # @cot/tsconfig — strict TypeScript presets
```
