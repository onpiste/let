import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";
import TermsClient from "./terms-client";

export const metadata: Metadata = {
  title: `Terms of Service - ${BRAND_CONFIG.name}`,
  description: `Review our terms of service for using ${BRAND_CONFIG.name}'s AI-powered browser automation platform. Understand user rights, service limitations, and usage policies.`,
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/terms-of-service`,
  },
};

export default function TermsOfServicePage() {
  return <TermsClient />;
}
