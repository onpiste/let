import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";
import CookiesClient from "./cookies-client";

export const metadata: Metadata = {
  title: `Cookie Policy - ${BRAND_CONFIG.name}`,
  description: `Understand how ${BRAND_CONFIG.name} uses cookies to enhance your experience. Manage cookie preferences and learn about tracking, analytics, and personalization settings.`,
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/cookies`,
  },
};

export default function CookiesPage() {
  return <CookiesClient />;
}
