"use client";

import { trpc } from "@/lib/trpc";
import { motion } from "framer-motion";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { createLogger } from "@cot/extension-logger";

import { ActivityHeatmap } from "./components/ActivityHeatmap";
import { UsageTypeChart } from "./components/UsageTypeChart";

const logger = createLogger("dashboard:client");
export default function DashboardClient() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // Redirect unauthenticated users to home page
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/");
    }
  }, [status, router]);

  // Get user data
  const { isLoading: userLoading } = trpc.user.getUserInfo.useQuery(undefined, {
    enabled: !!session?.user
  });
  logger.info("userLoading", userLoading);
  logger.info("session", session);
  // Get usage activity for heatmap
  const { data: usageActivity } = trpc.user.getUsageActivity.useQuery(
    undefined,
    {
      enabled: !!session?.user
    }
  );

  // Get usage by type for chart
  const { data: usageByType } = trpc.user.getUsageByType.useQuery(undefined, {
    enabled: !!session?.user
  });

  if (status === "loading" || userLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
          <p className="mt-2 text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8">
      {/* Welcome Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <h1 className="text-3xl text-foreground">
          Welcome back, {session.user?.name || session.user?.email}!
        </h1>
      </motion.div>
      {/* Activity Heatmap */}
      <div className="mb-8">
        <ActivityHeatmap
          data={usageActivity || []}
          onDayClick={(date, count) => {
            // Handle day click if needed
          }}
        />
      </div>

      {/* Usage by Type Chart */}
      <div className="mb-8">
        <UsageTypeChart data={usageByType || []} />
      </div>
    </div>
  );
}
