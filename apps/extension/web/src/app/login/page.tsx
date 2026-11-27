import type { Metadata } from "next";
import { Suspense } from "react";
import { BRAND_CONFIG } from "@/config/brand.config";
import LoginClient from "./login-client";

export const metadata: Metadata = {
  title: `Login - ${BRAND_CONFIG.name}`,
  description: `Sign in to your ${BRAND_CONFIG.name} account to access AI-powered browser automation and web task management.`,
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LoginClient />
    </Suspense>
  );
}
