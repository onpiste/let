import { env } from "@/env.mjs";
import { trpc } from "@/lib/trpc";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useMemo } from "react";

import { type PlanApiType } from "../config/pricing.config";

// Define subscription plan type
export type PlanType = PlanApiType;

// Define subscription period type
export type PeriodType = "monthly" | "yearly";

export function useSubscription() {
  // Initialize Stripe client
  const stripePromise = useMemo<Promise<Stripe | null>>(
    () => loadStripe(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY),
    []
  );

  // Use tRPC mutation to create subscription session
  const createSubscriptionMutation =
    trpc.payment.createSubscription.useMutation();

  return {
    /**
     * Subscribe to plan
     * @param plan Plan type (pro or max)
     * @param period Subscription period (monthly or yearly)
     */
    subscribe: async (plan: PlanType, period: PeriodType) => {
      try {
        // Call backend API to create subscription session
        const response = await createSubscriptionMutation.mutateAsync({
          plan,
          period
        });

        // Load Stripe client
        const stripe = await stripePromise;

        if (stripe === null) {
          console.error("[useSubscription] Failed to load Stripe");
          throw new Error("Failed to load Stripe");
        }

        if (!response?.id) {
          console.error(
            "[useSubscription] No session ID in response:",
            response
          );
          throw new Error("No session ID returned from server");
        }
        const result = await stripe.redirectToCheckout({
          sessionId: response.id
        });

        if (result.error) {
          console.error("[useSubscription] Redirect failed:", result.error);
          throw new Error(
            result.error.message || "Failed to redirect to checkout"
          );
        }

        return { success: true };
      } catch (error) {
        console.error("[useSubscription] Error:", error);
        return { success: false, error };
      }
    }
  };
}
