import { createLogger } from "@onpiste/logger";
import { extensionAuthStore } from "../auth/extensionAuth";
import type { UserProfile } from "../auth/types";
import { API_URL } from "../constants";
import { initializeTRPCClient } from "../trpc/client";

const SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const TOKEN_EXPIRY_DAYS = 30;
const logger = createLogger("AuthSyncService");

export class AuthSyncService {
  // `NodeJS.Timeout` does not exist in a Chrome extension context.
  // Use `number | null` for timer handles. See:
  // https://developer.mozilla.org/en-US/docs/Web/API/setInterval
  // https://github.com/DefinitelyTyped/DefinitelyTyped/issues/45177
  private syncIntervalId: number | null = null;

  /**
   * Initiate login flow by opening login page in new tab
   * This should be called from the background script
   */
  async initiateLogin(): Promise<{
    success: boolean;
    token?: string;
    error?: string;
    message?: string;
  }> {
    try {
      const extensionId = chrome.runtime.id;
      const loginUrl = `${API_URL}/login?extension=true&extensionId=${extensionId}`;

      logger.info("opening login page", {
        extensionId,
        loginUrl,
      });

      // Open login page in new tab
      await chrome.tabs.create({
        url: loginUrl,
        active: true,
      });

      // Return success immediately - the actual token processing
      // will be handled by the external message listener in authHandler
      return {
        success: true,
        message: "Login page opened successfully",
      };
    } catch (error) {
      console.error("[AuthSyncService] Login error:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Process login success token from external message
   */
  async processLoginSuccess(
    token: string,
    tokenExpiry?: number,
  ): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      // Save the token and fetch user profile
      const expiry = tokenExpiry || Date.now() + TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
      logger.info("processing login success", {
        hasToken: !!token,
        hasTokenExpiry: typeof tokenExpiry === "number",
        effectiveExpiry: expiry,
      });
      await extensionAuthStore.saveAuth({ token, tokenExpiry: expiry });
      await this.fetchUserProfile();

      // Start periodic sync
      this.startPeriodicSync();
      logger.info("login success processed");

      return { success: true };
    } catch (error) {
      console.error("[AuthSyncService] Error processing login success:", error);
      return {
        success: false,
        error: "Failed to process login success",
      };
    }
  }

  /**
   * Fetch user profile from API using tRPC client
   */
  async fetchUserProfile(): Promise<UserProfile | null> {
    try {
      const token = await extensionAuthStore.getToken();
      if (!token) {
        logger.warn("fetchUserProfile aborted because no valid token is available");
        throw new Error("No valid token available");
      }

      logger.info("fetching user profile");
      // Initialize or update the tRPC client
      const trpcClient = initializeTRPCClient(API_URL, token);

      try {
        // Call the API using the tRPC client
        const userData = await (trpcClient as any).user.getExtensionUserInfo.query();
        // Use a more appropriate logging method
        if (typeof chrome !== "undefined" && chrome.runtime) {
          chrome.runtime.sendMessage({
            type: "LOG",
            level: "info",
            message: "[AuthSyncService] Fetching user profile data",
            data: userData,
          });
        }

        if (userData) {
          logger.info("fetched user profile successfully", {
            userId: userData.id,
            email: userData.email,
            planType: userData.planType,
            subscriptionStatus: userData.subscriptionStatus,
          });
          const userProfile: UserProfile = {
            id: userData.id,
            name: userData.name,
            email: userData.email,
            image: userData.image || null,
            planType: userData.planType,
            usedCredits: userData.usedCredits,
            storageUsed: userData.storageUsed,
            monthlyCredits: userData.monthlyCredits,
            subscriptionStatus: userData.subscriptionStatus,
            planEndDate: userData.planEndDate,
          };
          await extensionAuthStore.saveUserProfile(userProfile);
          return userProfile;
        }

        return null;
      } catch (trpcError: any) {
        // Handle tRPC errors
        if (trpcError?.data?.code === "UNAUTHORIZED" || trpcError?.status === 401) {
          logger.warn("profile request unauthorized, attempting token refresh", {
            code: trpcError?.data?.code,
            status: trpcError?.status,
          });
          // Token expired, try to refresh
          const refreshed = await this.refreshToken();
          if (refreshed) {
            // Retry with new token
            return await this.fetchUserProfile();
          }
          // Refresh failed, clear auth state
          console.error("[AuthSyncService] Token refresh failed, authentication required");
          throw new Error(
            "Authentication failed. Please log in again. Token refresh was unsuccessful.",
          );
        }
        // Re-throw other errors
        console.error("[AuthSyncService] Profile fetch error:", trpcError);
        throw trpcError;
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      console.error("[AuthSyncService] Profile fetch error:", errorMessage, error);

      // If it's an authentication error, ensure we clear auth state
      if (
        errorMessage.includes("Authentication failed") ||
        errorMessage.includes("No valid token")
      ) {
        // Auth state will be cleared by refreshToken if it fails
        return null;
      }

      // For other errors, return null but don't clear auth
      return null;
    }
  }

  /**
   * Refresh authentication token using the refresh endpoint
   * This allows tokens expired within grace period to be refreshed without re-login
   */
  async refreshToken(): Promise<boolean> {
    try {
      const currentData = await extensionAuthStore.get();
      const oldToken = currentData.token;

      if (!oldToken) {
        logger.warn("refreshToken skipped because no token is available");
        return false;
      }

      logger.info("refreshing auth token");
      // Call refresh endpoint
      const response = await fetch(`${API_URL}/api/auth/extension/refresh-token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${oldToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error(`[AuthSyncService] Token refresh failed: ${response.status}`, errorData);
        logger.warn("token refresh failed", {
          status: response.status,
        });
        // If refresh fails, clear auth and require re-login
        await extensionAuthStore.clearAuth();
        return false;
      }

      const data = (await response.json()) as {
        success: boolean;
        token?: string;
        tokenExpiry?: number;
      };

      if (data.success && data.token && data.tokenExpiry) {
        // Save new token
        await extensionAuthStore.saveAuth({
          token: data.token,
          tokenExpiry: data.tokenExpiry,
        });
        logger.info("token refreshed successfully", {
          tokenExpiry: data.tokenExpiry,
        });
        return true;
      }

      // Refresh failed, clear auth
      logger.warn("token refresh response was missing required fields", {
        success: data.success,
        hasToken: !!data.token,
        hasTokenExpiry: !!data.tokenExpiry,
      });
      await extensionAuthStore.clearAuth();
      return false;
    } catch (error) {
      console.error("[AuthSyncService] Token refresh error:", error);
      // On error, clear auth to require re-login
      await extensionAuthStore.clearAuth();
      return false;
    }
  }

  /**
   * Logout - clear all auth data
   */
  async logout(): Promise<void> {
    logger.info("logging out and clearing auth state");
    this.stopPeriodicSync();
    await extensionAuthStore.clearAuth();
  }

  /**
   * Start periodic profile sync
   */
  startPeriodicSync(): void {
    // Clear existing interval if any
    this.stopPeriodicSync();

    // Sync immediately
    logger.info("starting periodic profile sync", {
      intervalMs: SYNC_INTERVAL_MS,
    });
    this.fetchUserProfile().catch(console.error);

    // Set up periodic sync
    this.syncIntervalId = setInterval(() => {
      this.fetchUserProfile().catch(console.error);
    }, SYNC_INTERVAL_MS) as unknown as number;
  }

  /**
   * Stop periodic profile sync
   */
  stopPeriodicSync(): void {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
      logger.info("stopped periodic profile sync");
    }
  }

  /**
   * Check if user is authenticated
   */
  async isAuthenticated(): Promise<boolean> {
    return await extensionAuthStore.isTokenValid();
  }

  /**
   * Get current user profile
   */
  async getCurrentUser(): Promise<UserProfile | null> {
    return await extensionAuthStore.getUserProfile();
  }
}

// Export singleton instance
export const authSyncService = new AuthSyncService();
