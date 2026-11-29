"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

interface GoogleOneTapProps {
  onSuccess?: () => void;
  onError?: (error: any) => void;
}

interface GoogleOneTapApiResponse {
  success: boolean;
  verified?: boolean;
  user?: {
    id: string;
    email: string;
    name: string;
    image: string;
  };
  error?: string;
}

declare global {
  interface Window {
    google: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          prompt: (callback?: (notification: any) => void) => void;
          renderButton: (element: HTMLElement, config: any) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

export default function GoogleOneTap({
  onSuccess,
  onError
}: GoogleOneTapProps) {
  const { status, update } = useSession();
  const router = useRouter();
  const initialized = useRef(false);
  const scriptLoaded = useRef(false);
  const lastAttempt = useRef<number>(0);
  const userDismissed = useRef(false);
  const fedcmDisabled = useRef(false);
  const COOLDOWN_TIME = 30000; // 30-second cooldown
  const USER_DISMISSED_COOLDOWN = 300000; // 5-minute user dismissed cooldown

  const handleCredentialResponse = useCallback(
    async (response: any) => {
      try {
        const verifyResponse = await fetch("/api/auth/google-one-tap", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            credential: response.credential
          })
        });

        if (!verifyResponse.ok) {
          throw new Error(
            `Token verification failed: ${verifyResponse.status}`
          );
        }

        const result = (await verifyResponse.json()) as GoogleOneTapApiResponse;

        if (result.success) {
          // Refresh session data
          await update();

          // Wait briefly for session update to take effect, then redirect
          setTimeout(() => {
            router.push("/dashboard");
          }, 200);

          onSuccess?.();
        } else {
          throw new Error(result.error || "Login failed");
        }
      } catch (error) {
        onError?.(error);
      }
    },
    [update, router, onSuccess, onError]
  );

  useEffect(() => {
    // If user is already logged in, do not show One Tap
    if (status === "authenticated") {
      return;
    }

    // Avoid duplicate initialization
    if (initialized.current || scriptLoaded.current) {
      return;
    }

    // Add global error handler to catch FedCM-related errors
    const originalError = window.console.error;
    window.console.error = (...args) => {
      const errorMessage = args.join(" ");

      // Detect FedCM-related errors and handle silently
      if (
        errorMessage.includes("FedCM") ||
        errorMessage.includes("GSI_LOGGER") ||
        errorMessage.includes("Error retrieving a token") ||
        errorMessage.includes("NetworkError") ||
        errorMessage.includes("third-party sign-in") ||
        errorMessage.includes("prompt UI status methods") ||
        errorMessage.includes("becomes mandatory")
      ) {
        // Still show errors in development, silent in production
        if (process.env.NODE_ENV === "development") {
        }

        // Mark FedCM as disabled, but use the same 5-minute cooldown
        fedcmDisabled.current = true;
        lastAttempt.current = Date.now(); // Reset time, start 5-minute cooldown
        return;
      }

      // Display other errors normally
      originalError.apply(console, args);
    };

    const initializeGoogleOneTap = () => {
      // Check if user previously dismissed or FedCM is disabled, but allow retry after 5 minutes
      if (
        (userDismissed.current || fedcmDisabled.current) &&
        Date.now() - lastAttempt.current < USER_DISMISSED_COOLDOWN
      ) {
        return;
      }

      // Reset state after 5 minutes to allow retry
      if (Date.now() - lastAttempt.current >= USER_DISMISSED_COOLDOWN) {
        userDismissed.current = false;
        fedcmDisabled.current = false;
      }

      // Check regular cooldown to avoid frequent calls
      if (Date.now() - lastAttempt.current < COOLDOWN_TIME) {
        return;
      }

      if (typeof window !== "undefined" && window.google?.accounts?.id) {
        try {
          initialized.current = true;
          lastAttempt.current = Date.now();

          const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

          if (!clientId) {
            return;
          }

          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: handleCredentialResponse,
            auto_select: false,
            cancel_on_tap_outside: false,
            itp_support: true,
            use_fedcm_for_prompt: true // Enable FedCM API
          });

          // Show One Tap prompt
          window.google.accounts.id.prompt((notification: any) => {
            // FedCM compatible handling - only use isSkippedMoment which is still supported
            if (notification?.isSkippedMoment?.()) {
              userDismissed.current = true;
              lastAttempt.current = Date.now();
            }

            // Handle FedCM errors - get detailed reason if available
            if (notification?.getMomentType?.() === "skipped") {
              const reason = notification?.getSkippedReason?.();
              if (reason === "fedcm_error") {
                fedcmDisabled.current = true;
                lastAttempt.current = Date.now();
              }
            }
          });
        } catch (_error) {
          // Silently handle initialization errors in production, use 5-minute cooldown
          fedcmDisabled.current = true;
          lastAttempt.current = Date.now();
        }
      } else {
        const apiStatus = {
          windowExists: typeof window !== "undefined",
          googleExists: !!window?.google,
          accountsExists: !!window?.google?.accounts,
          idExists: !!window?.google?.accounts?.id
        };

        if (!apiStatus.idExists) {
          return; // Return silently, wait for next render
        }
      }
    };

    // Check if script already exists
    const existingScript = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    if (existingScript) {
      scriptLoaded.current = true;
      initializeGoogleOneTap();
    } else {
      // Load Google One Tap script
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        scriptLoaded.current = true;
        initializeGoogleOneTap();
      };
      script.onerror = () => {
        fedcmDisabled.current = true;
        lastAttempt.current = Date.now(); // Start 5-minute cooldown
      };

      document.head.appendChild(script);
    }

    return () => {
      // Restore original console.error
      window.console.error = originalError;

      // Cleanup
      if (window.google?.accounts?.id) {
        try {
          window.google.accounts.id.disableAutoSelect();
        } catch (_error) {}
      }
    };
  }, [status, handleCredentialResponse]);

  // If logged in, render nothing
  if (status === "authenticated") {
    return null;
  }

  return null; // One Tap is displayed automatically, no UI rendering needed
}
