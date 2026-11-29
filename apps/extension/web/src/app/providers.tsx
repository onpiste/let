"use client";

import { Layout } from "@/components/Layout";
import { SessionProvider } from "next-auth/react";
import type React from "react";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <Layout>{children}</Layout>
    </SessionProvider>
  );
}
