# @cot/extension

A Chrome/Firefox MV3 extension that lets Cot read the browser you are already
signed into. It has a side panel for page summaries and table scraping, plus
local bookmarks. The onpiste feature port and the shared Cot chat UI come next.

## Build and load

```bash
bun run --filter @cot/extension build          # Chrome
bun run --filter @cot/extension build:firefox  # Firefox
```

Chrome: open `chrome://extensions`, turn on Developer mode, choose **Load
unpacked** and pick `apps/extension/dist`. Click the toolbar icon to open the
side panel.

Firefox: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
Add-on** and pick `apps/extension/dist-firefox/manifest.json`; open the sidebar
from the browser's sidebar menu. The Firefox build is the same bundle with
`background.scripts`, `options_ui` and `sidebar_action`.

For development:

```bash
bun run --filter @cot/extension dev   # rebuilds background.js on change
```

Reload the extension at `chrome://extensions` after a rebuild.

## Sign in

Open the extension's options, set the **Cot origin** (for local development
`http://localhost:8787`; production is your deployment's origin), then press
**Sign in with Cot**.

The extension opens the Cot Google sign-in with a PKCE challenge. Cot returns
a one-time code to `chrome.identity.getRedirectURL()`; the extension trades it
for a bearer at `/auth/token`, stores it in `chrome.storage.local` as
`cot.session`, and opens one WebSocket to `/extension`.

The server accepts Chrome redirects of the form
`https://<extension-id>.chromiumapp.org/` and Firefox redirects on
`*.extensions.allizom.org`; the PKCE verifier protects the code. A production
build should pin the extension id with a `key` in the Chrome manifest and a
stable `browser_specific_settings.gecko.id` in the Firefox one.

## What it can do

| Command            | What it returns                                                  |
| ------------------ | ---------------------------------------------------------------- |
| `tabs`             | Open tabs with title, URL and active flag                        |
| `read` / `extract` | The active page's URL, title and visible text (up to 100k chars) |
| `scrape`           | One table from the active page: headers, rows, table count       |

The side panel has two cards:

- **Summary** reads the active page and asks Cot (`POST
/extension/summarize`, the user's configured model) for a Markdown summary.
- **Scraper** finds every table, lets you switch between them, extracts the
  largest by default, and accumulates rows across pages:
  - table picker with row × column counts;
  - **Next page** when the page has a next/load-more control;
  - **Load more** when the list grows on scroll;
  - page/row counts, preview and download-CSV.

Bookmarks live in the options page: a title plus a prompt or snippet, stored
in `chrome.storage.local`. They are local to this browser for now; the Cot
side-panel integration will use the same store.

Cot exposes these as `browserTabs`, `browserRead` and `browserScrape` only
while the extension's socket is connected. The tools are read-only and need no
approval.

## Permissions

- `tabs` / `scripting`: find the active tab and run the read/table function.
- `identity`: the PKCE sign-in window.
- `storage`: origin, session and connection status.
- `alarms`: reconnect after Chrome suspends the service worker.
- `<all_urls>`: read whatever page the user is on. Narrow this once the
  browser-automation feature set is fixed.

## Limits

- The browser APIs go through `webextension-polyfill` (`browser.*`), so the
  same background runs in Chrome and Firefox.
- Firefox uses `background.scripts` and has no `chrome.debugger`; the current
  read/scrape path is DOM-level (`scripting`), not CDP. It is not yet verified
  on a real Firefox profile.
- Read-only except the scraper's own Next page/Load more click; no other
  click/type/navigation yet, so no approval flow is needed.
- Pagination is heuristic (rel=next, Next/Load more text, or infinite scroll);
  sites with custom pagination controls may need a selector later.
- Table detection is `<table>` only; div-based grids need the onpiste
  `scraper-inject` detector port.
- Summary uses the model configured in Cot Settings; it is a normal paid model
  call, not a local heuristical summary.
- Bookmarks are local to the extension; the Cot side-panel/DO sync is later.
- The full onpiste feature port (chat UI, local mode, the onpiste scraper
  engine and its Scraper/Bookmarks panels) is still to come; this app is the
  working Cot bridge.
