// src/app/settings/page.tsx
import type { Metadata } from "next";
import { Suspense } from "react";
import { BRAND_CONFIG } from "@/config/brand.config";
import { requireAuthenticatedPageSession } from "@/server/page-auth";
import SettingsClient from "./settings-client";

export const metadata: Metadata = {
  title: `Settings - ${BRAND_CONFIG.name}`,
  description: `Manage your ${BRAND_CONFIG.name} account settings, billing preferences, and preferences.`,
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SettingsPage() {
  await requireAuthenticatedPageSession();

  return (
    <Suspense fallback={<div>Loading...</div>}>
      <SettingsClient />
    </Suspense>
  );
}
