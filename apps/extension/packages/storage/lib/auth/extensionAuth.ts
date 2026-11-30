import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";
import {
  DEFAULT_AUTH_DATA,
  type ExtensionAuthData,
  type UserProfile
} from "./types";

export interface ExtensionAuthStorage extends BaseStorage<ExtensionAuthData> {
  saveAuth: (data: { token: string; tokenExpiry: number }) => Promise<void>;
  saveUserProfile: (profile: UserProfile) => Promise<void>;
  clearAuth: () => Promise<void>;
  isTokenValid: () => Promise<boolean>;
  getToken: () => Promise<string | null>;
  getUserProfile: () => Promise<UserProfile | null>;
}

/**
 * Create storage for extension authentication data
 */
const storage = createStorage<ExtensionAuthData>(
  "extension-auth",
  DEFAULT_AUTH_DATA,
  {
    storageEnum: StorageEnum.Local,
    liveUpdate: true
  }
);

/**
 * Decode JWT payload to extract expiration time
 * This is a simple decode without verification (for validation only)
 * Uses standard base64url decoding for browser compatibility
 */
function decodeJWTPayloadExp(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) {
      return null;
    }

    // Standard base64url decoding:
    // 1. Replace base64url characters with base64 characters
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");

    // 2. Add padding: base64 strings must be multiples of 4
    // Standard calculation: (4 - (length % 4)) % 4 gives correct padding count
    const paddingNeeded = (4 - (base64.length % 4)) % 4;
    if (paddingNeeded > 0) {
      base64 += "=".repeat(paddingNeeded);
    }

    // 3. Decode using standard atob (works in all browsers and extensions)
    const jsonPayload = atob(base64);
    const payload = JSON.parse(jsonPayload) as { exp?: number };

    // exp is in seconds, convert to milliseconds for comparison
    return payload.exp ? payload.exp * 1000 : null;
  } catch (error) {
    console.error("[ExtensionAuth] Error decoding JWT payload:", error);
    return null;
  }
}

export const extensionAuthStore: ExtensionAuthStorage = {
  ...storage,

  /**
   * Save authentication token and expiry
   */
  async saveAuth(data: { token: string; tokenExpiry: number }) {
    const currentData = await storage.get();
    await storage.set({
      ...currentData,
      token: data.token,
      tokenExpiry: data.tokenExpiry,
      lastSync: Date.now()
    });
  },

  /**
   * Save user profile data
   */
  async saveUserProfile(profile: UserProfile) {
    const currentData = await storage.get();
    await storage.set({
      ...currentData,
      userProfile: profile,
      lastSync: Date.now()
    });
  },

  /**
   * Clear all authentication data (logout)
   */
  async clearAuth() {
    await storage.set(DEFAULT_AUTH_DATA);
  },

  /**
   * Check if the stored token is still valid
   * Validates both local expiry timestamp and JWT exp field
   */
  async isTokenValid(): Promise<boolean> {
    const data = await storage.get();
    if (!data.token || !data.tokenExpiry) {
      return false;
    }

    const now = Date.now();
    const oneMinute = 1 * 60 * 1000; // 1 minute buffer

    // Check local expiry timestamp (stored when token was saved)
    const localExpiryValid = data.tokenExpiry > now + oneMinute;
    if (!localExpiryValid) {
      return false;
    }

    // Also check JWT exp field to ensure token hasn't been revoked or modified
    const jwtExp = decodeJWTPayloadExp(data.token);
    if (jwtExp === null) {
      // If we can't decode JWT, trust local expiry (backward compatibility)
      return true;
    }

    // JWT exp is in seconds, convert to milliseconds for comparison
    const jwtExpiryValid = jwtExp > now + oneMinute;

    // Token is valid only if both checks pass
    return jwtExpiryValid;
  },

  /**
   * Get the stored authentication token
   */
  async getToken(): Promise<string | null> {
    const data = await storage.get();
    const isValid = await this.isTokenValid();
    return isValid ? data.token : null;
  },

  /**
   * Get the stored user profile
   */
  async getUserProfile(): Promise<UserProfile | null> {
    const data = await storage.get();
    return data.userProfile;
  }
};
