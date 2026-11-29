import { createLogger } from "@cot/extension-logger";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";
import {
  NATIVE_AUTH_PARAMS,
  type NativeTokenRequest,
  type NativeTokenResponse,
  type User
} from "@cot/shared";

import { extensionAuthStore } from "../auth/extensionAuth";
import type { UserProfile } from "../auth/types";
import { COT_ROUTES } from "../constants";

const SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const logger = createLogger("AuthSyncService");

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** RFC 7636 verifier and S256 challenge. */
async function pkcePair() {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

/**
 * Cot accounts have no plans or credits: the user's own Cot model and keys
 * decide what they can use. MAX keeps the extension's quota checks out of
 * the way.
 */
function toProfile(user: User): UserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.picture,
    planType: PLAN_TYPES.MAX,
    monthlyCredits: 0,
    usedCredits: 0,
    storageUsed: 0,
    subscriptionStatus: null,
    planEndDate: null
  };
}

/**
 * Signs the extension in to Cot with the native-app flow (NATIVE_AUTH_PARAMS
 * in @cot/shared): Google sign-in in a chrome.identity window, redirected to
 * this extension's chromiumapp.org URL with a one-time code, which is traded
 * with the PKCE verifier for a 30-day bearer token.
 */
export class AuthSyncService {
  // `NodeJS.Timeout` does not exist in a Chrome extension context.
  private syncIntervalId: number | null = null;

  /** Runs the whole sign-in; call it from the background script. */
  async initiateLogin(): Promise<{ success: boolean; error?: string }> {
    try {
      const { verifier, challenge } = await pkcePair();
      const redirectUri = chrome.identity.getRedirectURL("callback");
      const loginUrl = new URL(COT_ROUTES.login);
      loginUrl.searchParams.set(NATIVE_AUTH_PARAMS.redirectUri, redirectUri);
      loginUrl.searchParams.set(NATIVE_AUTH_PARAMS.codeChallenge, challenge);

      logger.info("opening Cot sign-in", { redirectUri });
      const finalUrl = await chrome.identity.launchWebAuthFlow({
        url: loginUrl.toString(),
        interactive: true
      });
      const code = finalUrl
        ? new URL(finalUrl).searchParams.get(NATIVE_AUTH_PARAMS.code)
        : null;
      if (!code) throw new Error("Sign-in was cancelled.");

      const body: NativeTokenRequest = { code, codeVerifier: verifier };
      const response = await fetch(COT_ROUTES.token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (!response.ok) {
        throw new Error(`Sign-in failed (${response.status}).`);
      }
      // Trust boundary: Cot's /auth/token response (NativeTokenResponse).
      const data = (await response.json()) as NativeTokenResponse;
      await extensionAuthStore.saveAuth({
        token: data.token,
        tokenExpiry: data.expiresAt * 1000
      });
      await extensionAuthStore.saveUserProfile(toProfile(data.user));
      this.startPeriodicSync();
      logger.info("signed in to Cot");
      return { success: true };
    } catch (error) {
      logger.warn("sign-in did not complete", { error: String(error) });
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /** Refreshes the profile from AUTH_ROUTES.me; signs out on 401. */
  async fetchUserProfile(): Promise<UserProfile | null> {
    const token = await extensionAuthStore.getToken();
    if (!token) return null;
    try {
      const response = await fetch(COT_ROUTES.me, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.status === 401) {
        // Cot tokens can't be refreshed; the user signs in again.
        logger.warn("Cot token rejected, signing out");
        await this.logout();
        return null;
      }
      if (!response.ok) return await extensionAuthStore.getUserProfile();
      // Trust boundary: Cot's /auth/me response.
      const profile = toProfile((await response.json()) as User);
      await extensionAuthStore.saveUserProfile(profile);
      return profile;
    } catch (error) {
      // Offline or Cot unreachable: keep the profile we have.
      logger.warn("profile refresh failed", { error: String(error) });
      return await extensionAuthStore.getUserProfile();
    }
  }

  async logout(): Promise<void> {
    logger.info("logging out and clearing auth state");
    this.stopPeriodicSync();
    await extensionAuthStore.clearAuth();
  }

  startPeriodicSync(): void {
    this.stopPeriodicSync();
    void this.fetchUserProfile();
    this.syncIntervalId = setInterval(() => {
      void this.fetchUserProfile();
    }, SYNC_INTERVAL_MS) as unknown as number;
  }

  stopPeriodicSync(): void {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }
  }

  async isAuthenticated(): Promise<boolean> {
    return await extensionAuthStore.isTokenValid();
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    return await extensionAuthStore.getUserProfile();
  }
}

export const authSyncService = new AuthSyncService();
