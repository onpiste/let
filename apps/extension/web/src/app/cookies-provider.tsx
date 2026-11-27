"use client";

import Cookies from "js-cookie";
import Link from "next/link";
import { useEffect } from "react";
import { Toaster, toast } from "sonner";
import { BRAND_CONFIG } from "@/config/brand.config";

const COOKIE_CONSENT_KEY = BRAND_CONFIG.storageKeys.cookieConsent;

export function CookiesProvider() {
  useEffect(() => {
    const cookieConsent = Cookies.get(COOKIE_CONSENT_KEY);

    if (!cookieConsent) {
      // Show the cookie consent toast if user hasn't consented yet
      toast(
        <div>
          <p>
            We use cookies for authentication and payment processing. By using {BRAND_CONFIG.name},
            you consent to our use of essential cookies.{" "}
            <Link href="/cookies" className="text-blue-600 hover:underline">
              Learn more
            </Link>
          </p>
        </div>,
        {
          duration: Number.POSITIVE_INFINITY, // Toast stays until dismissed
          position: "bottom-left",
          id: "cookie-consent", // Unique ID to prevent duplicates
          dismissible: false, // Cannot be dismissed by clicking outside
          cancel: false, // Hide the close button
          actionButtonStyle: {
            backgroundColor: "#e5e5e5",
            color: "#000000",
          },
          action: {
            label: "Got it",
            onClick: () => {
              Cookies.set(COOKIE_CONSENT_KEY, "true", { expires: 365 }); // Set cookie for 1 year
            },
          },
        },
      );
    }
  }, []);

  return <Toaster position="bottom-left" />;
}
