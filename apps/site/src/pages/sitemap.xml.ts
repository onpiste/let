import type { APIRoute } from "astro";

import { publishedPosts } from "../posts";

/** Every public page; the landing is listed at /, where it is served. */
export const GET: APIRoute = async ({ site }) => {
  const posts = await publishedPosts();
  const pages = [
    { path: "/" },
    { path: "/blogs/" },
    ...posts.map((p) => ({
      path: `/blogs/${p.id}/`,
      lastmod: (p.data.updated ?? p.data.date).toISOString().slice(0, 10)
    })),
    { path: "/privacy-policy/" },
    { path: "/terms-of-service/" },
    { path: "/cookies/" }
  ];
  const urls = pages
    .map(
      ({ path, lastmod }: { path: string; lastmod?: string }) =>
        `<url><loc>${new URL(path, site).href}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`
    )
    .join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
};
