# rv-mcp

A standalone MCP server that searches Hipcamp for campsites that suit an RV,
for ChatGPT, Claude, Cursor and any other MCP client. It is its own Cloudflare Worker, deployed on
its own; it shares nothing with the Cot assistant at runtime.

It is read-only: it finds sites and links to Hipcamp, where the person books.

## Tools

| Tool              | What it does                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `search_rv_sites` | Campgrounds with RV sites near a place (`location`, or `latitude`/`longitude`) within `radius_miles` (default 50). Filters: rig type and length, hookups, pull-through/back-in, 2WD road, surface, level site, pets, amenities, instant book, max price. With `arrive`/`depart`, only places free for the whole stay, priced for it. |
| `get_rv_sites`    | The RV sites at one campground: max rig length, hookups, road and access, price, availability and total with fees for the dates, and the host's overview (often states 30/50 amp).                                                                                                                                                   |

Results carry a Hipcamp link with the dates filled in and up to five photos
(of the campground, or of each site).

## Cards with photos (ChatGPT widgets)

Each tool points at a UI resource (`src/widget/`), so ChatGPT shows its
result as a row of cards with a photo carousel instead of text:

- `search_rv_sites` → `ui://widget/campgrounds-v7.html`: price, rating,
  RV site count, "View on Hipcamp".
- `get_rv_sites` → `ui://widget/rv-sites-v6.html`: max rig length,
  availability, total with fees, hookups, road, "Book on Hipcamp".

Photo lists travel in the result's `_meta` (keyed by item id), which the
widget reads and the model never sees; each item keeps one cover `photo` in
the data. Photo URLs used to be most of every result, and ChatGPT reads
`content` and `structuredContent` both, so they doubled the cost of each call
to the model and slowed long chats.

`shell.ts` holds what both share: styles, the carousel, and the bridge that
reads the tool's `structuredContent` from `window.openai` or the MCP Apps
`postMessage` protocol. The CSP allows images from `img.hipcamp.com` and
this server's own origin (for telemetry) only.
Hosts cache a widget by URI, so bump its version in `src/widget/register.ts`
whenever its HTML (or `shell.ts`) changes.
Older versions stay readable (a URI template serves the current page under
any version): ChatGPT keeps its cached tool list after a deploy and asks for
the URI it knows, and a missing widget leaves the chat waiting until it
times out.

The widgets report how far they got (`boot`, `host`, `rendered`, errors) and
once their settled `layout` (frame size, `maxHeight`, whether it scrolls) as
image beacons to `GET /widget-log`, which logs them under the scope
`rv-mcp.widget`. That is the only way to see inside ChatGPT's sandbox when a
call succeeds on the server but the chat still times out. Beacons carry
lifecycle events and error messages, never the user's chat or results.

## Changing the tools

ChatGPT caches the tool list when the app is connected and only re-reads it
when you refresh the app (Settings → Apps → the app → Refresh). Until then it
calls the old definitions against the new server, so every change must work
for a client that still holds the old list:

- Don't rename or remove a tool, a parameter or an enum value, and don't make
  a parameter required. Add optional parameters instead.
- Don't rename a widget; bump only its `-vN` suffix (old versions keep
  resolving, see above).
- After changing a tool definition, refresh the app in ChatGPT.

`src/contract.test.ts` holds the published contract and fails on any of the
breaking changes above. When a change really is meant to break it, update the
contract in the same commit and refresh the app.

## How it reaches Hipcamp

Hipcamp has no public developer API. The server calls the GraphQL endpoints
Hipcamp's own web app uses, without signing in:

- `POST /graphql/search` (persisted query, `landFilter` variables) for search
- `POST /graphql/camper` (persisted query, `siteFilter`) for a campground's sites

Each request carries the web app's `hipcamp-platform: Web` header and its
`hipcamp-api-key`. Only query hashes are sent, never query text, and they
change when Hipcamp ships a new front end. A stale hash fails with "Hipcamp
changed its web app": open hipcamp.com's search and a campground page with
the browser's network tab open, copy the new `sha256Hash` values into
`wrangler.jsonc`, and redeploy.

Filter enum values (`FIFTH_WHEELER`, `PULL_THROUGH`, `LOOSE_GRAVEL`, …) and
quirks (`maxRvLength` is a string; the server does not geocode `q`; it widens
sparse areas past the bounding box) were confirmed against the live API; the
mapping lives in `src/hipcamp/filters.ts`.

This is an unofficial integration: check Hipcamp's terms before running it
in public, and prefer a partner arrangement with Hipcamp if you build on it.

Place names are geocoded with OpenStreetMap Nominatim, falling back to
Open-Meteo when Nominatim rate-limits. Neither needs a key. Models usually
know coordinates, and the tool asks for them first.

## Run and deploy

From `apps/rv-mcp`:

```sh
cp .dev.vars.example .dev.vars    # fill in HIPCAMP_API_KEY
bun run dev                        # http://localhost:8787/mcp
bunx wrangler secret put HIPCAMP_API_KEY
bun run deploy
```

## Connect an agent

The server is stateless Streamable HTTP with no authentication at
`https://rv.runlet.us/mcp` (also `https://<your-worker>.workers.dev/mcp`), so
any MCP client can add it by URL. A fork changes the domain in `routes` in
`wrangler.jsonc`; it must be a zone in the same Cloudflare account, and
`wrangler deploy` creates the DNS record and certificate. The widgets' CSP and
beacon address follow whichever host the request came in on.

- **ChatGPT**: turn on developer mode (Settings → Apps → Advanced), then create
  an app with the URL and no authentication. Results show as photo cards.
- **Claude** (claude.ai, desktop, mobile): Settings → Connectors → Add custom
  connector, with the URL.
- **Claude Code**: `claude mcp add --transport http rv <url>`.
- **Cursor, VS Code, Windsurf, Codex, Gemini CLI** and other config-file
  clients: an HTTP (`"url"`) server entry with the URL.
- **A client that only speaks stdio**: run it through a bridge such as
  `npx mcp-remote <url>`.

It is built to accept what real clients send, not only what the spec asks:

- Protocol versions from 2024-11-05 onward, and the 2026 revision.
- A client that doesn't accept `text/event-stream` (only `application/json`,
  `*/*` or no `Accept` header) gets a plain JSON reply instead of a 406.
- CORS is open, so browser-based clients (MCP Inspector, web agents) work.
- `/mcp/` (trailing slash) works like `/mcp`.
- Tool schemas avoid keywords some function-calling APIs reject
  (`exclusiveMinimum`, `oneOf`, huge integer bounds); `src/contract.test.ts`
  checks this.
- Every result has a JSON text block as well as `structuredContent`, for
  clients that read only text. Widgets are an extra for hosts that render
  them.

`src/http.test.ts` covers the HTTP side. Checked against the official Python
SDK (1.x and 2.x), the TypeScript SDK (1.x and 2.x), Claude Code and a
cross-origin browser client. The old HTTP+SSE transport (`/sse`) is not
served; a client that needs it can use `mcp-remote`.
