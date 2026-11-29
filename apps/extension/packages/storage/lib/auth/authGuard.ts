/**
 * AuthGuard - Centralized authentication management
 * Provides unified authentication checks across the application
 */

import { extensionAuthStore } from "./extensionAuth";

export class AuthenticationRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthenticationRequiredError";
  }
}

export class AuthGuard {
  /**
   * Require user to be authenticated
   * @throws AuthenticationRequiredError if not authenticated
   * @returns The authentication token
   */
  static async requireAuth(): Promise<string> {
    const isAuthenticated = await extensionAuthStore.isTokenValid();

    if (!isAuthenticated) {
      throw new AuthenticationRequiredError(
        "This operation requires authentication. Please sign in."
      );
    }

    const token = await extensionAuthStore.getToken();
    if (!token) {
      throw new AuthenticationRequiredError(
        "Failed to retrieve authentication token"
      );
    }

    return token;
  }

  /**
   * Check authentication status without throwing
   * @returns true if user is authenticated, false otherwise
   */
  static async isAuthenticated(): Promise<boolean> {
    return await extensionAuthStore.isTokenValid();
  }

  /**
   * Get auth token if available (returns null if not authenticated)
   * @returns The auth token or null
   */
  static async getTokenIfAvailable(): Promise<string | null> {
    const isAuthenticated = await AuthGuard.isAuthenticated();
    if (!isAuthenticated) {
      return null;
    }
    return await extensionAuthStore.getToken();
  }
}
