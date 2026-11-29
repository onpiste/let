"use client";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenuItem,
  useSidebar
} from "@/components/ui/sidebar";
import { BRAND_CONFIG } from "@/config/brand.config";
import { getTokenLimitForPlan } from "@/features/premium/config/pricing.config";
import { trpc } from "@/lib/trpc";
import { guardNavigation } from "@/utils/navigationGuard"; // Import navigation guard function
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Crown,
  Folder,
  Layers
} from "lucide-react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { formatNumber } from "@cot/extension-shared/lib/utils/formatters";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";
import { cn } from "@cot/extension-ui/lib/utils";

import { UserMenu } from "./UserMenu";

export function NavSidebar({ className }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [activeItem, setActiveItem] = React.useState<string>("dashboard");
  const [upgradeButtonState, setUpgradeButtonState] = React.useState<
    "default" | "hover" | "active"
  >("default");
  const { data: session } = useSession();
  const { state: sidebarState, toggleSidebar } = useSidebar();
  const isSidebarCollapsed = sidebarState === "collapsed";

  // Get user info including credits and storage data
  const { data: userData, isLoading } = trpc.user.getUserInfo.useQuery(
    undefined,
    {
      enabled: !!session?.user
    }
  );

  // Get user's flexible credits info
  const { data: flexibleCredits, isLoading: isFlexCreditsLoading } =
    trpc.user.getFlexibleCredits.useQuery(undefined, {
      enabled: !!session?.user
    });

  // Calculate percentage
  const creditsUsed = userData?.usedCredits ?? 0;
  const creditsLimit = getTokenLimitForPlan(userData?.planType);
  const creditsPercentage = Math.min(
    100,
    Math.round((creditsUsed / creditsLimit) * 100)
  );

  // Calculate flexible credits usage percentage
  const flexCreditsUsed = flexibleCredits?.totalUsed ?? 0;
  const flexCreditsPurchased = flexibleCredits?.totalPurchased ?? 0;
  const flexCreditsPercentage =
    flexCreditsPurchased > 0
      ? Math.min(
          100,
          Math.round((flexCreditsUsed / flexCreditsPurchased) * 100)
        )
      : 0;

  // Determine if user has purchased flexible credits
  const hasFlexCredits = !isFlexCreditsLoading && flexCreditsPurchased > 0;

  // Set active item based on current path
  React.useEffect(() => {
    if (pathname?.includes("dashboard")) {
      setActiveItem("dashboard");
    } else if (pathname?.includes("settings")) {
      setActiveItem("settings");
    }
  }, [pathname]);

  function navigateToPricing() {
    guardNavigation(() => {
      router.push("/pricing");
    });
  }

  function handleDashboardClick() {
    guardNavigation(() => {
      setActiveItem("dashboard");
      router.push("/dashboard");
    });
  }

  function handleSettingsClick() {
    guardNavigation(() => {
      setActiveItem("settings");
      router.push("/settings");
    });
  }

  // Render user info and credits content
  const renderUsageContent = () => (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-secondary-foreground text-sm font-medium">
            Credits
          </span>
          <span className="text-xs text-muted-foreground">
            {isLoading
              ? "Loading..."
              : `${formatNumber(creditsUsed)} / ${formatNumber(creditsLimit)} used`}
          </span>
        </div>
        <Progress value={isLoading ? 0 : creditsPercentage} className="h-2" />
      </div>

      {/* Flexible credits progress bar */}
      {hasFlexCredits && (
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-secondary-foreground text-sm font-medium">
              Flex credits
            </span>
            <span className="text-xs text-muted-foreground">
              {isFlexCreditsLoading
                ? "Loading..."
                : `${formatNumber(flexCreditsUsed)} / ${formatNumber(flexCreditsPurchased)} used`}
            </span>
          </div>
          <Progress value={flexCreditsPercentage} className="h-2" />
        </div>
      )}
      {userData?.planType !== PLAN_TYPES.PRO &&
        userData?.planType !== PLAN_TYPES.MAX && (
          <Button
            className={cn(
              "w-full shadow-none",
              upgradeButtonState === "default"
                ? "bg-blue-100 text-blue-600"
                : "bg-primary text-primary-foreground"
            )}
            onMouseEnter={() => setUpgradeButtonState("hover")}
            onMouseLeave={() => setUpgradeButtonState("default")}
            onMouseDown={() => setUpgradeButtonState("active")}
            onMouseUp={() => setUpgradeButtonState("hover")}
            onClick={navigateToPricing}
          >
            <Crown className="mr-1 h-4 w-4" />
            Upgrade
          </Button>
        )}
    </>
  );

  return (
    <Sidebar
      className={cn(
        "border-r",
        className,
        isSidebarCollapsed ? "w-12" : "w-64"
      )}
      variant="sidebar"
      collapsible="icon"
    >
      <SidebarHeader
        className={cn(
          "pl-5 py-5",
          "group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center"
        )}
      >
        <div className="flex items-center justify-between">
          <div
            className="flex flex-1 cursor-pointer items-center group-data-[collapsible=icon]:hidden"
            onClick={() => guardNavigation(() => router.push("/dashboard"))}
          >
            <img
              src="/static/logo.webp"
              alt={BRAND_CONFIG.name}
              className="mr-1 ml-[-5px] h-[30px] w-[30px]"
            />
            <Image
              src="/static/Onpiste.svg"
              alt={BRAND_CONFIG.name}
              width={108}
              height={30}
              className="h-auto"
              priority
            />
          </div>
          <Button
            className={cn(
              "flex items-center justify-center h-8 w-8 bg-transparent hover:bg-accent",
              "group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:min-w-8 group-data-[collapsible=icon]:ml-2"
            )}
            onClick={toggleSidebar}
            aria-label="Toggle Sidebar"
          >
            {isSidebarCollapsed ? (
              <ArrowRightToLine className="h-5 w-5 text-gray-500" />
            ) : (
              <ArrowLeftToLine className="h-5 w-5 text-gray-500" />
            )}
            <span className="sr-only">Toggle Sidebar</span>
          </Button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <div className="space-y-1 px-2">
          <SidebarMenuItem
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-3 cursor-pointer transition-colors group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center",
              activeItem === "dashboard"
                ? "bg-gray-100"
                : "hover:bg-gray-50 text-secondary-foreground"
            )}
            onClick={handleDashboardClick}
          >
            <div className="flex items-center gap-2">
              <Layers
                className={cn(
                  "h-5 w-5",
                  activeItem === "dashboard" ? "" : "text-secondary-foreground"
                )}
              />
              <span className="text-sm font-medium group-data-[collapsible=icon]:hidden">
                Dashboard
              </span>
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-3 cursor-pointer transition-colors group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center",
              activeItem === "settings"
                ? "bg-gray-100 text-blue-600"
                : "hover:bg-gray-50 text-secondary-foreground"
            )}
            onClick={handleSettingsClick}
          >
            <div className="flex items-center gap-2">
              <Folder
                className={cn(
                  "h-5 w-5",
                  activeItem === "settings"
                    ? "text-blue-600"
                    : "text-secondary-foreground"
                )}
              />
              <span className="text-sm font-medium group-data-[collapsible=icon]:hidden">
                Settings
              </span>
            </div>
          </SidebarMenuItem>
        </div>
      </SidebarContent>

      <Separator className="my-2 group-data-[collapsible=icon]:hidden" />

      {/* Crown icon shown when collapsed */}
      <div className="hidden group-data-[collapsible=icon]:mt-auto group-data-[collapsible=icon]:mb-4 group-data-[collapsible=icon]:block group-data-[collapsible=icon]:px-2">
        <Popover>
          <PopoverTrigger asChild>
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-600 hover:bg-primary hover:text-white">
              <Crown className="h-5 w-5" />
            </div>
          </PopoverTrigger>
          <PopoverContent className="w-80 space-y-4 p-4" side="top">
            {renderUsageContent()}
          </PopoverContent>
        </Popover>
      </div>

      {/* User avatar shown when collapsed */}
      <div className="hidden group-data-[collapsible=icon]:mb-4 group-data-[collapsible=icon]:block group-data-[collapsible=icon]:px-2">
        <UserMenu className="flex justify-center border-0! p-0!" />
      </div>

      {/* Full content shown when expanded */}
      <SidebarFooter className="mt-auto space-y-4 px-4 py-3 group-data-[collapsible=icon]:hidden">
        {renderUsageContent()}
        <div className="relative">
          <UserMenu className="group-data-[collapsible=icon]:border-0! group-data-[collapsible=icon]:p-0!" />
        </div>
      </SidebarFooter>
      <div className="flex items-center justify-center gap-1.5 pt-0 pb-2 text-xs text-muted-foreground">
        <Link href="/blogs" className="transition-colors hover:text-foreground">
          Blog
        </Link>
        <span>·</span>
        <a
          href={BRAND_CONFIG.url.discord}
          target="_blank"
          rel="noopener noreferrer"
          className="transition-colors hover:text-foreground"
        >
          Community
        </a>
      </div>
    </Sidebar>
  );
}
