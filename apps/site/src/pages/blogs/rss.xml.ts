import type { APIRoute } from "astro";

import { publishedPosts } from "../../posts";
import { SITE } from "../../site";

const escape = (text: string) =>
  text.replace(
    /[<>&"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] ?? c
  );

/** The blog as an RSS feed, for readers and aggregators. */
export const GET: APIRoute = async ({ site }) => {
  const posts = await publishedPosts();
  const items = posts
    .map((post) => {
      const link = new URL(`/blogs/${post.id}/`, site).href;
      return `<item><title>${escape(post.data.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${post.data.date.toUTCString()}</pubDate><description>${escape(post.data.description)}</description></item>`;
    })
    .join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escape(SITE.name)} blog</title><link>${new URL("/blogs/", site).href}</link><description>${escape(SITE.description)}</description>${items}</channel></rss>`;
  return new Response(body, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" }
  });
};
