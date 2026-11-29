import { env } from "@/env.mjs";
import { trpc } from "@/lib/trpc";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useMemo } from "react";

import type { PeriodType, PlanType } from "./useSubscription";

/**
 * Hook for handling subscription upgrades
 * Handles upgrading from lower plans to higher plans, or from monthly to yearly billing
 */
export function useUpgrade() {
  // Initialize Stripe client
  const stripePromise = useMemo<Promise<Stripe | null>>(
    () => loadStripe(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY),
    []
  );

  // Use tRPC mutation to create upgrade session
  const upgradeSubscriptionMutation =
    trpc.payment.upgradeSubscription.useMutation();

  return {
    /**
     * Upgrade subscription plan
     * @param newPlan New plan type (pro or max)
     * @param newPeriod New subscription period (monthly or yearly)
     */
    upgrade: async (newPlan: PlanType, newPeriod: PeriodType) => {
      try {
        // Call backend API to create upgrade session
        const response = await upgradeSubscriptionMutation.mutateAsync({
          newPlan,
          newPeriod
        });

        // Load Stripe client
        const stripe = await stripePromise;
        if (stripe === null) {
          throw new Error("Failed to load Stripe");
        }

        // Redirect to Stripe checkout page
        await stripe.redirectToCheckout({
          sessionId: response.id
        });

        return { success: true };
      } catch (error) {
        return { success: false, error };
      }
    },

    // Upgrade status
    isUpgrading: upgradeSubscriptionMutation.isLoading,
    upgradeError: upgradeSubscriptionMutation.error
  };
}
