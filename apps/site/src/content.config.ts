import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

/**
 * Blog posts: Markdown files in src/content/blog. The file name is the
 * URL (/blogs/<name>/); the frontmatter feeds the page's SEO tags and its
 * schema.org BlogPosting (pages/blogs/[slug].astro).
 */
const blog = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    author: z.string().default("The Runlet team"),
    /** An image under public/, used for social cards. */
    cover: z.string().optional(),
    keywords: z.array(z.string()).default([]),
    draft: z.boolean().default(false)
  })
});

export const collections = { blog };
