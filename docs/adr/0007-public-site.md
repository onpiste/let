# 0007: Public pages are static Astro HTML in the same Worker

## Status

Accepted.

## Context

Runlet had no page for people who aren't signed in: `/` showed a sign-in
button. The extension came with onpiste.work, a Next.js site with a landing
page, 52 blog posts, accounts, Stripe plans, a dashboard and an API.
Accounts, settings and the model are Runlet's own now, so only the marketing
side was still useful, and Runlet needs room for SEO, a tag manager and a blog.

## Decision

- **`apps/site`** (`@runlet/site`) ports onpiste's pages (hero, who it's for,
  features, FAQ, blog, legal) to Astro with Tailwind, as static
  HTML: the landing page, `/blogs/` with Markdown posts, `/privacy-policy/`,
  `/terms-of-service/`, `/cookies/`, `sitemap.xml`, `robots.txt` and an RSS feed. Each page carries
  canonical, Open Graph and schema.org (JSON-LD) metadata. Google Tag Manager
  is added only when `PUBLIC_GTM_ID` is set at build time.
- **One Worker, one domain.** `apps/web`'s Vite build copies the site's files
  into its static assets (`apps/web/site-pages.ts`). The Worker answers `/`
  itself (`run_worker_first`): the app for a signed-in user, the landing
  page (`/landing/`, canonical `/`) for everyone else, never cached. Other
  public paths are plain assets.
- The site uses the chat's colour tokens (`@runlet/chat/styles/tokens.css`), so
  it matches the app in light and dark mode.
- onpiste.work's accounts, payments, dashboard, API and old posts were not
  carried over; they stay in git history.

## Consequences

- A fork gets a landing page and blog with no extra deployment; its domain
  comes from `wrangler.jsonc`.
- Public pages need no JavaScript and are fast to crawl. Static HTML can't
  vary by visitor; anything personal belongs in the app.
- `bun run dev` serves the site's last build; rebuild it
  (`bun run --filter @runlet/site build`) after editing, or run
  `bun run --filter @runlet/site dev` to work on it alone.
