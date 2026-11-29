"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { getTokenLimitForPlan } from "@/features/premium/config/pricing.config";
import { trpc } from "@/lib/trpc";
import { Crown } from "lucide-react";
// src/features/settings/components/UsageSettings.tsx
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { formatNumber } from "@cot/extension-shared/lib/utils/formatters";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";
import { cn } from "@cot/extension-ui/lib/utils";

export default function UsageSettings() {
  const { data: session } = useSession();
  const [upgradeButtonState, setUpgradeButtonState] = useState<
    "default" | "hover" | "active"
  >("default");
  const [_isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  // toast imported from sonner, no need for useToast

  // Get user information, including credits and storage data
  const { data: user, isLoading: isUserLoading } =
    trpc.user.getUserInfo.useQuery(undefined, {
      enabled: !!session?.user?.id
    });

  // Get user's flexible credits information
  const { data: flexibleCredits, isLoading: isFlexCreditsLoading } =
    trpc.user.getFlexibleCredits.useQuery(undefined, {
      enabled: !!session?.user?.id
    });

  // Create Stripe checkout session for flexible credits purchase
  const createCheckoutMutation =
    trpc.payment.createFlexibleCreditsCheckout.useMutation({
      onSuccess: (data) => {
        // Redirect to Stripe checkout page
        if (data.url) {
          window.location.href = data.url;
        }
      },
      onError: (error) => {
        toast.error(`Failed to create checkout session: ${error.message}`);
        setIsLoading(false);
      }
    });

  // Calculate percentage
  const creditsUsed = user?.usedCredits ?? 0;
  const creditsLimit = getTokenLimitForPlan(user?.planType);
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

  // Check if user has purchased flexible credits
  const hasFlexCredits = !isFlexCreditsLoading && flexCreditsPurchased > 0;

  // Calculate subscription end date and remaining days
  const formatPlanEndDate = () => {
    // If it's free plan and no subscription status, return free plan info directly
    if (user?.planType === PLAN_TYPES.FREE && !user?.subscriptionStatus) {
      return { text: "You are currently on the Free plan.", daysLeft: 0 };
    }

    // If no plan end date and not free plan
    if (!user?.planEndDate) {
      return { text: "No active subscription", daysLeft: 0 };
    }

    const endDate = new Date(user.planEndDate);
    const today = new Date();

    // Calculate remaining days
    const diffTime = endDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    // Format date, like 'Apr 26, 2025'
    const formattedDate = endDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });

    // Show different messages based on subscription status
    let message = "";
    if (user?.subscriptionStatus === "canceled") {
      message = `Your plan will expire on ${formattedDate} (in ${diffDays} days).`;
    } else if (user?.subscriptionStatus === "active") {
      message = `Next plan refresh on ${formattedDate} (in ${diffDays} days).`;
    } else if (!user?.subscriptionStatus) {
      // If user has no subscription (subscriptionStatus is null or undefined)
      message =
        user?.planType === PLAN_TYPES.FREE
          ? "You are currently on the Free plan."
          : `Plan ends on ${formattedDate} (in ${diffDays} days).`;
    } else {
      // Other statuses (like expired)
      message = `Plan ends on ${formattedDate} (in ${diffDays} days).`;
    }

    return {
      text: message,
      daysLeft: diffDays
    };
  };

  const planEndInfo = formatPlanEndDate();

  function navigateToPricing() {
    router.push("/pricing");
  }

  // Handle buying flexible credits - FREE users go to pricing page, paid users go directly to payment page
  const _handleBuyCredits = () => {
    // If it's FREE user, go to pricing page
    if (user?.planType === PLAN_TYPES.FREE) {
      navigateToPricing();
      return;
    }

    setIsLoading(true);
    // Set default credits amount based on user's plan type
    const defaultCredits = user?.planType === PLAN_TYPES.PRO ? 50 : 25;
    createCheckoutMutation.mutate({
      creditsAmount: defaultCredits
    });
  };

  return (
    <div className="space-y-8">
      <h1 className="text-lg">Usage</h1>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-medium">Current plan</h3>
            {user?.planType === PLAN_TYPES.PRO ? (
              <Badge
                variant="secondary"
                className="rounded-full bg-blue-100 text-blue-800 shadow-none hover:bg-blue-100"
              >
                Pro Plan
              </Badge>
            ) : user?.planType === PLAN_TYPES.MAX ? (
              <Badge
                variant="secondary"
                className="rounded-full bg-purple-100 text-purple-800 shadow-none hover:bg-purple-100"
              >
                Max Plan
              </Badge>
            ) : (
              <Badge
                variant="secondary"
                className="rounded-full bg-gray-100 text-gray-800 shadow-none hover:bg-gray-100"
              >
                Free Plan
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{planEndInfo.text}</p>
        </div>

        {user?.planType !== PLAN_TYPES.PRO &&
          user?.planType !== PLAN_TYPES.MAX && (
            <Button
              className={cn(
                "shadow-none w-fit",
                upgradeButtonState === "default"
                  ? "bg-blue-100 text-blue-600"
                  : "bg-primary text-primary-foreground"
              )}
              variant={
                upgradeButtonState === "default" ? "secondary" : "default"
              }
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
      </div>

      <div className="space-y-2">
        <div className="flex justify-between">
          <h2 className="text-base font-medium">Credits</h2>
          <span className="text-sm text-muted-foreground">
            {isUserLoading
              ? "Loading..."
              : `${formatNumber(creditsUsed)} / ${formatNumber(creditsLimit)} used`}
          </span>
        </div>
        <Progress
          value={isUserLoading ? 0 : creditsPercentage}
          className="h-2"
        />
      </div>

      <Separator />
      {/* todo: add pay as you go */}
      {/* <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h3 className="font-medium">Pay as you go</h3>
          <p className="text-sm text-muted-foreground">
            {user?.planType === PLAN_TYPES.FREE
              ? "Upgrade to purchase more credits when needed."
              : "Once the usage limit is reached, you can purchase more credits."}
          </p>
        </div>
        <Button
          variant="secondary"
          className="shadow-none w-fit"
          onClick={handleBuyCredits}
          disabled={isLoading}
        >
          {user?.planType === PLAN_TYPES.FREE && <Crown className="h-4 w-4 mr-1" />}
          {isLoading ? "Loading..." : "Get more credits"}
        </Button>
      </div> */}

      {/* Flexible credits display - only show for paid users */}
      {user?.planType !== PLAN_TYPES.FREE && (
        <div className="mt-4 space-y-2">
          {hasFlexCredits && (
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-base font-medium">Flex credits</span>
                <span className="text-sm text-muted-foreground">
                  {isFlexCreditsLoading
                    ? "Loading..."
                    : `${formatNumber(flexCreditsUsed)} / ${formatNumber(flexCreditsPurchased)} used`}
                </span>
              </div>
              <Progress value={flexCreditsPercentage} className="h-2" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
