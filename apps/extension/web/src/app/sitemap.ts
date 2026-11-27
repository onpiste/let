import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";
import { getAllBlogs } from "@/lib/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = BRAND_CONFIG.url.base;
  const currentDate = new Date();

  // Core static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/blogs`,
      lastModified: currentDate,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/integrations`,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 0.75,
    },
    // Legal and policy pages
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: new Date("2025-12-30T00:00:00+00:00"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms-of-service`,
      lastModified: new Date("2025-12-30T00:00:00+00:00"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/cookies`,
      lastModified: new Date("2025-12-30T00:00:00+00:00"),
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  // Dynamically generate blog pages
  const blogs = await getAllBlogs();
  const blogPages: MetadataRoute.Sitemap = blogs.map((blog) => ({
    url: `${baseUrl}/blogs/${blog.slug}`,
    lastModified: new Date(blog.frontmatter.date),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  // Dynamically generate documentation pages
  // const docSlugs = getAllDocsStaticPaths();
  // const docPages: MetadataRoute.Sitemap = docSlugs.map((slug) => ({
  //   url: `${baseUrl}/docs/${slug}`,
  //   lastModified: currentDate,
  //   changeFrequency: "weekly" as const,
  //   priority: 0.8,
  // }));

  return [...staticPages, ...blogPages];
}
