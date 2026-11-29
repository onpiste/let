"use client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AccountSettings from "@/features/settings/components/AccountSettings";
import BillingSettings from "@/features/settings/components/BillingSettings";
import UsageSettings from "@/features/settings/components/UsageSettings";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export default function SettingsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currentTab, setCurrentTab } = useSettingsStore();

  // Get current tab from URL parameters and sync to store
  useEffect(() => {
    const tab = searchParams?.get("tab");

    if (
      tab &&
      ["account", "usage", "billing"].includes(tab) &&
      tab !== currentTab
    ) {
      // If URL has valid tab parameter and it's different from current tab, update current tab
      setCurrentTab(tab as "account" | "usage" | "billing");
    } else if (!tab && currentTab !== "account") {
      // Only redirect to account when URL has no tab parameter and current tab is not account
      const url = new URL(window.location.href);
      url.searchParams.set("tab", "account");
      router.replace(url.toString());
    }
  }, [searchParams, currentTab, setCurrentTab, router]);

  // Handle tab switching
  const handleTabChange = (tab: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    router.replace(url.toString());
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 md:py-8">
      <Tabs
        value={currentTab}
        onValueChange={handleTabChange}
        className="flex flex-col gap-4 md:flex-row md:items-start md:gap-10"
      >
        {/* Mobile: horizontal TabsList */}
        <TabsList className="w-full justify-between bg-muted p-1 md:hidden">
          <TabsTrigger value="account" className="flex-1">
            Account
          </TabsTrigger>
          <TabsTrigger value="usage" className="flex-1">
            Usage
          </TabsTrigger>
          <TabsTrigger value="billing" className="flex-1">
            Billing
          </TabsTrigger>
        </TabsList>

        {/* Desktop: vertical TabsList */}
        <TabsList className="hidden md:flex md:h-auto md:w-1/6 md:flex-col md:space-y-1 md:bg-transparent md:p-0">
          <TabsTrigger
            value="account"
            className="w-full justify-start md:bg-transparent md:shadow-none md:data-[state=active]:bg-muted md:data-[state=active]:shadow-sm"
          >
            Account
          </TabsTrigger>
          <TabsTrigger
            value="usage"
            className="w-full justify-start md:bg-transparent md:shadow-none md:data-[state=active]:bg-muted md:data-[state=active]:shadow-sm"
          >
            Usage
          </TabsTrigger>
          <TabsTrigger
            value="billing"
            className="w-full justify-start md:bg-transparent md:shadow-none md:data-[state=active]:bg-muted md:data-[state=active]:shadow-sm"
          >
            Billing
          </TabsTrigger>
        </TabsList>

        {/* Content area */}
        <div className="flex-1 md:min-h-[calc(100vh-12rem)] md:w-5/6">
          <TabsContent
            value="account"
            className="mt-4 md:mt-0 md:min-h-[calc(100vh-12rem)]"
          >
            <AccountSettings />
          </TabsContent>
          <TabsContent
            value="usage"
            className="mt-4 md:mt-0 md:min-h-[calc(100vh-12rem)]"
          >
            <UsageSettings />
          </TabsContent>
          <TabsContent
            value="billing"
            className="mt-4 md:mt-0 md:min-h-[calc(100vh-12rem)]"
          >
            <BillingSettings />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
