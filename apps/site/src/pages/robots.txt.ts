import type { APIRoute } from "astro";

/**
 * Public pages may be crawled; the app's own pages (chat, settings, inbox, feed)
 * and the API need a sign-in and have nothing to index.
 */
export const GET: APIRoute = ({ site }) =>
  new Response(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /auth/",
      "Disallow: /chat/",
      "Disallow: /settings",
      "Disallow: /tasks",
      "Disallow: /inbox",
      "Disallow: /feed",
      "Disallow: /landing/",
      "",
      `Sitemap: ${new URL("/sitemap.xml", site).href}`,
      ""
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
