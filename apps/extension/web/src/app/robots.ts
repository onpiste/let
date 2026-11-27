import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/*", "/dashboard/*", "/settings/*", "/_next/*", "/login/*"],
      },
      {
        userAgent: "GPTBot",
        disallow: ["/"],
      },
    ],
    sitemap: `${BRAND_CONFIG.url.base}/sitemap.xml`,
  };
}
