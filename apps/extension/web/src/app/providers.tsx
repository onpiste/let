"use client";

import { SessionProvider } from "next-auth/react";
import type React from "react";
import { Layout } from "@/components/Layout";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <Layout>{children}</Layout>
    </SessionProvider>
  );
}
