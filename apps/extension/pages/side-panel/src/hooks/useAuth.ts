import type { UserProfile } from "@onpiste/storage";
import { useCallback, useEffect, useState } from "react";

export interface UseAuthReturn {
  isAuthenticated: boolean;
  user: UserProfile | null;
  isLoading: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

/**
 * Custom hook for managing authentication state
 */
export function useAuth(): UseAuthReturn {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Check authentication status on mount
   */
  const checkAuth = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await chrome.runtime.sendMessage({
        type: "AUTH_CHECK_AUTH",
      });
      if (response.success) {
        setIsAuthenticated(response.isAuthenticated);
        setUser(response.user);
      } else {
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch (err) {
      console.error("Auth check failed:", err);
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Initiate login flow
   */
  const login = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await chrome.runtime.sendMessage({
        type: "AUTH_LOGIN",
      });

      if (response.success) {
        // Don't set authenticated state here, wait for notification
      } else {
        setError(response.error || "Login failed");
        throw new Error(response.error || "Login failed");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Login failed";
      setError(errorMessage);
      console.error("[useAuth] Login error:", err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Logout and clear auth data
   */
  const logout = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await chrome.runtime.sendMessage({
        type: "AUTH_LOGOUT",
      });

      if (response.success) {
        setIsAuthenticated(false);
        setUser(null);
      } else {
        setError(response.error || "Logout failed");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Logout failed";
      setError(errorMessage);
      console.error("Logout error:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Refresh user profile from server
   */
  const refreshProfile = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "AUTH_GET_PROFILE",
      });

      if (response.success) {
        setUser(response.user);
      } else {
        setError(response.error || "Failed to refresh profile");
      }
    } catch (err) {
      console.error("Profile refresh error:", err);
      setError("Failed to refresh profile");
    }
  }, []);

  // Check auth status on mount
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Listen for login success notifications from background script
  useEffect(() => {
    const handleMessage = (message: any) => {
      if (message.type === "AUTH_LOGIN_SUCCESS_NOTIFICATION") {
        setIsAuthenticated(message.data.isAuthenticated);
        setUser(message.data.user);
        setIsLoading(false);
      }
    };

    // Add message listener
    chrome.runtime.onMessage.addListener(handleMessage);

    // Cleanup listener on unmount
    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
    };
  }, []);

  return {
    isAuthenticated,
    user,
    isLoading,
    error,
    login,
    logout,
    refreshProfile,
  };
}
