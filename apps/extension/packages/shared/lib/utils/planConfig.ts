/**
 * Shared plan configuration
 * This is the single source of truth for plan types and token limits.
 * Used by both extension code (packages/storage) and web code (web/)
 */

/**
 * Plan type constants - use these instead of hardcoding strings
 */
export const PLAN_TYPES = {
  FREE: "FREE",
  PRO: "PRO",
  MAX: "MAX"
} as const;

/**
 * Supported plan types
 * BASIC is a legacy type and should be treated as FREE
 */
export type PlanType = (typeof PLAN_TYPES)[keyof typeof PLAN_TYPES];

/**
 * Token limits for each plan (in tokens, not credits)
 * These are the canonical values - all other files should reference these.
 */
export const PLAN_TOKEN_LIMITS = {
  FREE: 500_000, // 500k tokens
  PRO: 10_000_000, // 10M tokens
  MAX: 30_000_000 // 30M tokens
} as const;

/**
 * Get token limit for a plan type
 * @param planType - Plan type from database (FREE, BASIC, PRO, MAX, etc.)
 * @returns Token limit in tokens
 */
export function getTokenLimitForPlan(
  planType: string | null | undefined
): number {
  if (!planType) {
    return PLAN_TOKEN_LIMITS.FREE;
  }

  const upperPlanType = planType.toUpperCase();

  // BASIC is a legacy type, treat it as Free
  if (upperPlanType === "BASIC") {
    return PLAN_TOKEN_LIMITS.FREE;
  }
  if (upperPlanType === "PRO") {
    return PLAN_TOKEN_LIMITS.PRO;
  }
  if (upperPlanType === "MAX") {
    return PLAN_TOKEN_LIMITS.MAX;
  }

  return PLAN_TOKEN_LIMITS.FREE;
}
