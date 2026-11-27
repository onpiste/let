import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/config/brand.config";
import { requireAuthenticatedPageSession } from "@/server/page-auth";
import DashboardClient from "./dashboard-client";

export const metadata: Metadata = {
  title: `Dashboard - ${BRAND_CONFIG.name}`,
  description: "Your dashboard for managing your account and services.",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/dashboard`,
  },
};

export default async function DashboardPage() {
  await requireAuthenticatedPageSession();
  return <DashboardClient />;
}
