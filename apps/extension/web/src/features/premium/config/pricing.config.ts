/**
 * Shared pricing configuration
 * Unified management of all plan pricing information, avoid hardcoding
 */

import {
  getTokenLimitForPlan as getSharedTokenLimitForPlan,
  PLAN_TOKEN_LIMITS as SHARED_PLAN_TOKEN_LIMITS
} from "@cot/extension-shared/lib/utils/planConfig";

export type PeriodType = "monthly" | "yearly";

export type PlanDisplayName = "Free" | "Pro" | "Max";

export type PlanApiType = "pro" | "max";
/**
 * UI display name to API type mapping
 */
export const PLAN_NAME_TO_API_TYPE = {
  Free: null, // Free plan doesn't need API calls
  Pro: "pro",
  Max: "max"
} as const;

/**
 * API type to UI display name mapping
 */
export const API_TYPE_TO_PLAN_NAME = {
  pro: "Pro",
  max: "Max"
} as const;

/**
 * Plan hierarchy (used for determining upgrade paths)
 * The larger the number, the higher the plan level
 */
const PLAN_HIERARCHY: Record<PlanDisplayName, number> = {
  Free: 0,
  Pro: 1,
  Max: 2
};

/**
 * Token limits for each plan (in tokens, not credits)
 * These match the features in PLAN_METADATA
 *
 * Source of truth: @cot/extension-shared/lib/utils/planConfig.ts
 * This mapping converts from uppercase keys (FREE, PRO, MAX) to PascalCase (Free, Pro, Max)
 * for web UI consistency.
 */
export const PLAN_TOKEN_LIMITS = {
  Free: SHARED_PLAN_TOKEN_LIMITS.FREE, // 1M tokens
  Pro: SHARED_PLAN_TOKEN_LIMITS.PRO, // 10M tokens
  Max: SHARED_PLAN_TOKEN_LIMITS.MAX // 30M tokens
};

/**
 * Plan pricing configuration
 * Prices are in US dollars
 */
export const PLAN_PRICING = {
  Free: {
    monthly: 0,
    yearly: 0
  },
  Pro: {
    monthly: 12,
    yearly: 10 // Monthly price, billed annually
  },
  Max: {
    monthly: 30,
    yearly: 25 // Monthly price, billed annually
  }
} as const;

/**
 * Plan pricing configuration (in cents, for Stripe and other payment systems)
 * Prices are in cents (Stripe uses smallest currency unit)
 */
export const PLAN_PRICING_CENTS = {
  Free: {
    monthly: 0,
    yearly: 0
  },
  Pro: {
    monthly: 1200, // $12.00
    yearly: 1000 // $10.00 per month (yearly billing)
  },
  Max: {
    monthly: 2999, // $29.99
    yearly: 2500 // $25.00 per month (yearly billing)
  }
} as const;

/**
 * Plan metadata configuration
 * Contains plan display information, features, button text, etc.
 */
const PLAN_METADATA = {
  Free: {
    features: ["500k token usage"],
    buttonText: "Install Extension",
    isPopular: false,
    icon: "✨"
  },
  Pro: {
    features: ["10M token usage", "Unlimited scraper mode"],
    buttonText: "Get started",
    isPopular: true,
    icon: "🚀"
  },
  Max: {
    features: [
      "Everything in Pro",
      "30M token usage",
      "Priority support",
      "Early access to features",
      "More integrations"
    ],
    buttonText: "Get Max",
    isPopular: false,
    icon: "🔥"
  }
} as const;

/**
 * Get token limit for a plan type
 * @param planType - Plan type from database (FREE, BASIC, PRO, MAX, etc.)
 * @returns Token limit in tokens
 *
 * This function delegates to the shared implementation from @cot/extension-shared
 */
export function getTokenLimitForPlan(
  planType: string | null | undefined
): number {
  return getSharedTokenLimitForPlan(planType);
}

/**
 * Get total payment amount for a plan (annual total price)
 */
export function getPlanTotalCost(
  planName: PlanDisplayName,
  period: PeriodType
): number {
  const pricing = PLAN_PRICING[planName];
  if (period === "yearly") {
    return pricing.yearly * 12;
  }
  return pricing.monthly;
}

/**
 * Determine if it's a valid upgrade path
 */
export function isValidUpgrade(
  currentPlan: PlanDisplayName,
  currentPeriod: PeriodType,
  targetPlan: PlanDisplayName,
  targetPeriod: PeriodType
): boolean {
  // If target plan has higher level, it's a valid upgrade
  if (PLAN_HIERARCHY[targetPlan] > PLAN_HIERARCHY[currentPlan]) {
    return true;
  }

  // If plan is same but period upgrades from monthly to yearly, it's also valid upgrade
  if (
    targetPlan === currentPlan &&
    currentPeriod === "monthly" &&
    targetPeriod === "yearly"
  ) {
    return true;
  }

  // If target plan's total payment amount is greater than current plan, it's also valid upgrade
  const currentCost = getPlanTotalCost(currentPlan, currentPeriod);
  const targetCost = getPlanTotalCost(targetPlan, targetPeriod);
  if (targetCost > currentCost) {
    return true;
  }

  return false;
}

/**
 * Determine if button should be disabled
 */
export function shouldDisableButton(
  userPlanName: PlanDisplayName | null,
  userPlanPeriod: PeriodType | null,
  cardPlanName: PlanDisplayName,
  cardPlanPeriod: PeriodType
): boolean {
  // Free plan button is never disabled, allow users to install extension anytime
  if (cardPlanName === "Free") {
    return false;
  }

  // If no user info, don't disable
  if (!userPlanName) {
    return false;
  }

  // If user's current plan is same as card plan and period is same (for non-FREE plans)
  if (userPlanName === cardPlanName) {
    // For other plans, check if period matches
    if (userPlanPeriod === cardPlanPeriod) {
      return true;
    }
  }

  // If card plan's total payment amount is less than or equal to user's current plan, disable button
  if (userPlanPeriod) {
    const userPlanCost = getPlanTotalCost(userPlanName, userPlanPeriod);
    const cardPlanCost = getPlanTotalCost(cardPlanName, cardPlanPeriod);
    if (cardPlanCost <= userPlanCost) {
      return true;
    }
  }

  return false;
}

/**
 * Plan card data interface
 */
export interface PlanCardData {
  name: PlanDisplayName;
  price: string;
  features: readonly string[];
  buttonText: string;
  isPopular: boolean;
  savings?: string;
  icon?: string;
}

/**
 * Generate plan card data
 * Read data from PLAN_PRICING and PLAN_METADATA, automatically calculate savings
 */
export function generatePlanCards(): Record<PeriodType, PlanCardData[]> {
  const planNames = Object.keys(PLAN_PRICING) as PlanDisplayName[];

  const monthly: PlanCardData[] = planNames.map((planName) => {
    const pricing = PLAN_PRICING[planName];
    const metadata = PLAN_METADATA[planName];

    return {
      name: planName,
      price: pricing.monthly.toString(),
      features: metadata.features,
      buttonText: metadata.buttonText,
      isPopular: metadata.isPopular,
      icon: metadata.icon
    };
  });

  const yearly: PlanCardData[] = planNames.map((planName) => {
    const pricing = PLAN_PRICING[planName];
    const metadata = PLAN_METADATA[planName];

    // Calculate savings amount (only for non-free plans with yearly discount)
    const savings =
      pricing.monthly > 0 && pricing.yearly < pricing.monthly
        ? `Save $${(pricing.monthly - pricing.yearly) * 12} per year`
        : undefined;

    return {
      name: planName,
      price: pricing.yearly.toString(),
      features: metadata.features,
      buttonText: metadata.buttonText,
      isPopular: metadata.isPopular,
      icon: metadata.icon,
      savings
    };
  });

  return { monthly, yearly };
}
