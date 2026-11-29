"use client";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand.config";
import { trpc } from "@/lib/trpc";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  API_TYPE_TO_PLAN_NAME,
  isValidUpgrade,
  PLAN_NAME_TO_API_TYPE,
  type PlanApiType,
  type PlanDisplayName,
  shouldDisableButton as shouldDisableButtonUtil
} from "../config/pricing.config";
import { type PeriodType, useSubscription } from "../hooks/useSubscription";
import { useUpgrade } from "../hooks/useUpgrade";

interface PriceActionsProps {
  plan: PlanDisplayName;
  isPopular: boolean;
  buttonText: string;
  period: PeriodType;
}

export function PriceActions({
  plan,
  isPopular,
  buttonText,
  period
}: PriceActionsProps) {
  const { subscribe } = useSubscription();
  const { upgrade } = useUpgrade();
  const { data: session } = useSession();
  const router = useRouter();

  // Get user information, including current subscription status
  const { data: userInfo } = trpc.user.getUserInfo.useQuery(undefined, {
    enabled: !!session,
    staleTime: 1000 * 60 * 5 // 5 minute cache
  });

  // Get user's current plan display name and period
  const getUserPlanInfo = () => {
    if (!userInfo?.planType) {
      return {
        planName: null as PlanDisplayName | null,
        period: null as PeriodType | null
      };
    }

    // Convert API type to display name
    const apiType = userInfo.planType.toLowerCase() as PlanApiType;
    const planName: PlanDisplayName = API_TYPE_TO_PLAN_NAME[apiType] || "Free";

    // Get user's current plan period
    const period: PeriodType =
      userInfo.planEndDate && userInfo.planStartDate
        ? new Date(userInfo.planEndDate).getTime() -
            new Date(userInfo.planStartDate).getTime() >
          40 * 24 * 60 * 60 * 1000
          ? "yearly"
          : "monthly"
        : "monthly";

    return { planName, period };
  };

  // Determine if button should be disabled
  const shouldDisableButton = () => {
    const { planName: userPlanName, period: userPlanPeriod } =
      getUserPlanInfo();
    return shouldDisableButtonUtil(userPlanName, userPlanPeriod, plan, period);
  };

  // Get button text
  const getButtonText = () => {
    const { planName: userPlanName, period: userPlanPeriod } =
      getUserPlanInfo();

    if (!userPlanName) {
      return buttonText;
    }

    // User's current plan is same as card plan and period is same (for non-FREE plans)
    if (userPlanName === plan) {
      if (plan === "Free" || userPlanPeriod === period) {
        return "Your current plan";
      }
    }

    return buttonText;
  };

  // Determine if upgrade is needed (instead of new subscription)
  const needsUpgrade = () => {
    if (!userInfo?.planType) {
      return false;
    }

    // User already has subscription and subscription status is active
    if (userInfo.subscriptionStatus !== "active") {
      return false;
    }

    const { planName: userPlanName, period: userPlanPeriod } =
      getUserPlanInfo();

    if (!userPlanName || !userPlanPeriod) {
      return false;
    }

    // Determine if it's a valid upgrade path
    return isValidUpgrade(userPlanName, userPlanPeriod, plan, period);
  };

  // Define a state to track if button is in loading state
  const [isLoading, setIsLoading] = useState(false);

  const handleSubscribe = async () => {
    // If it's Free plan, go directly to Chrome Web Store
    if (plan === "Free") {
      window.open(BRAND_CONFIG.url.chromeExtension, "_blank");
      return;
    }

    // Check if user is logged in
    if (!session) {
      // Go directly to login page, don't show toast notification
      router.push("/login");
      return;
    }

    // Get API type
    const apiPlanType = PLAN_NAME_TO_API_TYPE[plan];
    if (!apiPlanType) {
      toast.error("Invalid plan", {
        description: "This plan is not available for subscription"
      });
      return;
    }

    // Set button to loading state
    setIsLoading(true);

    try {
      let result: any;

      // Decide whether to call regular subscription or upgrade based on user's current subscription status
      if (needsUpgrade()) {
        // Call upgrade hook
        result = await upgrade(apiPlanType, period);
      } else {
        // Call regular subscription hook
        result = await subscribe(apiPlanType, period);
      }

      if (!result.success) {
        throw new Error(
          needsUpgrade() ? "Upgrade failed" : "Subscription failed"
        );
      }
    } catch (error) {
      console.error(error);
      // Only show toast notification on error
      toast.error(needsUpgrade() ? "Upgrade failed" : "Subscription failed", {
        description: "Processing your request failed, please try again later"
      });

      // Reset button state on error
      setIsLoading(false);
    }
  };

  const isDisabled = shouldDisableButton();
  // If button is in loading state, show "Redirecting...", otherwise show normal text
  const displayText = isLoading ? "Redirecting..." : getButtonText();

  return (
    <Button
      variant={isPopular ? "default" : "secondary"}
      className="w-full shadow-none"
      onClick={handleSubscribe}
      disabled={isDisabled || isLoading}
    >
      {displayText}
    </Button>
  );
}
