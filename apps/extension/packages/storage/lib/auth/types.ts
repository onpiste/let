import type { PlanType } from "@cot/extension-shared/lib/utils/planConfig";

/**
 * User profile data synced from grafic backend
 */
export interface UserProfile {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  planType: PlanType;
  monthlyCredits: number;
  usedCredits: number;
  storageUsed: number;
  subscriptionStatus: string | null;
  planEndDate: number | null;
}

/**
 * Extension authentication data stored locally
 */
export interface ExtensionAuthData {
  token: string;
  tokenExpiry: number; // Unix timestamp in milliseconds
  userProfile: UserProfile | null;
  lastSync: number; // Unix timestamp in milliseconds
}

/**
 * Default auth state when not authenticated
 */
export const DEFAULT_AUTH_DATA: ExtensionAuthData = {
  token: "",
  tokenExpiry: 0,
  userProfile: null,
  lastSync: 0
};
