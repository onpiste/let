# rv-mcp

A standalone MCP server that searches Hipcamp for campsites that suit an RV,
for ChatGPT (or any MCP client). It is its own Cloudflare Worker, deployed on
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

- `search_rv_sites` → `ui://widget/campgrounds-v2.html`: price, rating,
  RV site count, "View on Hipcamp".
- `get_rv_sites` → `ui://widget/rv-sites-v1.html`: max rig length,
  availability, total with fees, hookups, road, "Book on Hipcamp".

`shell.ts` holds what both share: styles, the carousel, and the bridge that
reads the tool's `structuredContent` from `window.openai` or the MCP Apps
`postMessage` protocol. The CSP allows images from `img.hipcamp.com` only.
Hosts cache a widget by URI, so bump its version in `src/widget/register.ts`
whenever its HTML (or `shell.ts`) changes.
Older versions stay readable (a URI template serves the current page under
any version): ChatGPT keeps its cached tool list after a deploy and asks for
the URI it knows, and a missing widget leaves the chat waiting until it
times out.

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

## Connect ChatGPT

In ChatGPT, turn on developer mode (Settings → Apps → Advanced), then create
an app with the MCP server URL `https://<your-worker>.workers.dev/mcp` and
no authentication. The endpoint is stateless Streamable HTTP.
