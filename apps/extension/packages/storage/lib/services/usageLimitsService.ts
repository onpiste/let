import type { PlanType } from "@cot/extension-shared/lib/utils/planConfig";
import {
  getTokenLimitForPlan,
  PLAN_TYPES
} from "@cot/extension-shared/lib/utils/planConfig";

import { extensionAuthStore } from "../auth/extensionAuth";
import type { UserProfile } from "../auth/types";
import { API_URL, CLOUD_SYNC_ENABLED } from "../constants";

interface UsageLimits {
  monthlyTokens: number;
}

interface CurrentUsage {
  monthlyTokens: number;
}

interface LimitCheckResult {
  allowed: boolean;
  limitType?: string;
  currentUsage?: number;
  limitValue?: number;
  message?: string;
  severity?: "warning" | "error";
}

interface UsagePrecheck {
  estimatedTokens: number;
  taskTitle: string;
  taskComplexity?: "simple" | "moderate" | "complex";
}

class UsageLimitsService {
  private readonly softLimitThresholds = {
    warning: 0.8, // 80% of limit
    critical: 0.95 // 95% of limit
  };

  /**
   * Get usage limits for a plan type
   * Uses the token limits from pricing.config.ts
   */
  private getPlanLimits(planType: PlanType): UsageLimits {
    const monthlyTokens = getTokenLimitForPlan(planType);
    return {
      monthlyTokens
    };
  }

  /**
   * Check if user can execute a task based on current usage and limits
   */
  public async checkTaskExecutionAllowed(
    precheck: UsagePrecheck
  ): Promise<LimitCheckResult> {
    try {
      const authData = await extensionAuthStore.get();
      if (!authData?.userProfile) {
        return {
          allowed: false,
          message: "User not authenticated",
          severity: "error"
        };
      }

      const userProfile = authData.userProfile;
      const limits = this.getPlanLimits(userProfile.planType);

      // Get current usage from backend
      const currentUsage = await this.getCurrentUsage(userProfile);
      if (!currentUsage) {
        return {
          allowed: true,
          message: "Unable to verify usage limits",
          severity: "warning"
        };
      }

      // Check monthly token limit
      const projectedMonthlyTokens =
        currentUsage.monthlyTokens + precheck.estimatedTokens;
      if (projectedMonthlyTokens > limits.monthlyTokens) {
        return {
          allowed: false,
          limitType: "monthlyTokens",
          currentUsage: currentUsage.monthlyTokens,
          limitValue: limits.monthlyTokens,
          message: `Monthly token limit would be exceeded (${projectedMonthlyTokens}/${limits.monthlyTokens})`,
          severity: "error"
        };
      }

      // Check for warnings (soft limits)
      const monthlyTokensPercent =
        currentUsage.monthlyTokens / limits.monthlyTokens;

      if (monthlyTokensPercent > this.softLimitThresholds.warning) {
        const severity =
          monthlyTokensPercent > this.softLimitThresholds.critical
            ? "error"
            : "warning";
        return {
          allowed: true,
          limitType: "monthlyTokens",
          currentUsage: currentUsage.monthlyTokens,
          limitValue: limits.monthlyTokens,
          message: `Approaching monthly token limit (${Math.round(monthlyTokensPercent * 100)}%)`,
          severity
        };
      }

      return { allowed: true };
    } catch {
      return {
        allowed: true,
        message: "Unable to verify limits, proceeding with caution",
        severity: "warning"
      };
    }
  }

  /**
   * Estimate token usage for a task based on its characteristics
   */
  public estimateTokenUsage(
    taskTitle: string,
    pageContent?: string,
    taskComplexity: "simple" | "moderate" | "complex" = "moderate"
  ): number {
    // Base estimates by complexity
    const baseEstimates = {
      simple: 500, // Simple navigation, clicking
      moderate: 1500, // Data extraction, text input
      complex: 4000 // Complex multi-step automation
    };

    let estimate = baseEstimates[taskComplexity];

    // Adjust based on task title keywords
    const taskLower = taskTitle.toLowerCase();

    if (taskLower.includes("search") || taskLower.includes("find")) {
      estimate += 300;
    }
    if (taskLower.includes("form") || taskLower.includes("fill")) {
      estimate += 500;
    }
    if (taskLower.includes("extract") || taskLower.includes("scrape")) {
      estimate += 800;
    }
    if (taskLower.includes("navigate") || taskLower.includes("browse")) {
      estimate += 200;
    }

    // Adjust based on page content size (rough estimate)
    if (pageContent) {
      const contentLength = pageContent.length;
      if (contentLength > 10000) {
        estimate += 1000;
      } else if (contentLength > 5000) {
        estimate += 500;
      }
    }

    return estimate;
  }

  /**
   * Get current usage statistics from backend
   */
  private async getCurrentUsage(
    userProfile: UserProfile
  ): Promise<CurrentUsage | null> {
    if (!CLOUD_SYNC_ENABLED) return null;
    try {
      const authData = await extensionAuthStore.get();
      if (!authData?.token) {
        return null;
      }

      const response = await fetch(`${API_URL}/api/extension/usage-stats`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authData.token}`
        }
      });

      if (!response.ok) {
        return null;
      }

      return await response.json();
    } catch {
      return null;
    }
  }

  /**
   * Get usage limits for a specific plan type
   */
  public getLimitsForPlan(planType: PlanType): UsageLimits {
    return this.getPlanLimits(planType);
  }

  /**
   * Check if a specific limit type is approaching threshold
   */
  public async checkLimitStatus(limitType: keyof UsageLimits): Promise<{
    percentage: number;
    status: "ok" | "warning" | "critical" | "exceeded";
  }> {
    try {
      const authData = await extensionAuthStore.get();
      if (!authData?.userProfile) {
        return { percentage: 0, status: "ok" };
      }

      const limits = this.getPlanLimits(authData.userProfile.planType);
      const currentUsage = await this.getCurrentUsage(authData.userProfile);

      if (!currentUsage) {
        return { percentage: 0, status: "ok" };
      }

      const limitValue = limits[limitType];
      const currentValue = currentUsage[limitType];
      const percentage = currentValue / limitValue;

      if (percentage >= 1) {
        return { percentage: percentage * 100, status: "exceeded" };
      } else if (percentage >= this.softLimitThresholds.critical) {
        return { percentage: percentage * 100, status: "critical" };
      } else if (percentage >= this.softLimitThresholds.warning) {
        return { percentage: percentage * 100, status: "warning" };
      } else {
        return { percentage: percentage * 100, status: "ok" };
      }
    } catch {
      return { percentage: 0, status: "ok" };
    }
  }

  /**
   * Get user-friendly upgrade suggestions based on usage patterns
   */
  public getUpgradeSuggestion(
    planType: PlanType,
    currentUsage: CurrentUsage
  ): string | null {
    const limits = this.getPlanLimits(planType);

    if (planType === PLAN_TYPES.PRO || planType === PLAN_TYPES.MAX) {
      return null; // Already on highest plan
    }

    const tokenUsagePercent = currentUsage.monthlyTokens / limits.monthlyTokens;

    if (tokenUsagePercent > 0.8) {
      // FREE and BASIC (legacy) users should upgrade to PRO
      const nextPlan: PlanType = PLAN_TYPES.PRO;
      return `Consider upgrading to ${nextPlan} for increased limits and better performance.`;
    }

    return null;
  }
}

// Create singleton instance
export const usageLimitsService = new UsageLimitsService();

// Export types and class for external use
export type { CurrentUsage, LimitCheckResult, UsageLimits, UsagePrecheck };
export { UsageLimitsService };
