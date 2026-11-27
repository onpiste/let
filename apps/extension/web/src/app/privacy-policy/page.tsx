import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";
import PrivacyPolicyClient from "./privacy-policy-client";

export const metadata: Metadata = {
  title: `Privacy Policy - ${BRAND_CONFIG.name}`,
  description: `Learn how ${BRAND_CONFIG.name} protects your privacy and handles your data. Comprehensive privacy policy covering browser automation, data storage, user rights, and GDPR compliance.`,
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/privacy-policy`,
  },
};

export default function PrivacyPolicyPage() {
  return <PrivacyPolicyClient />;
}
