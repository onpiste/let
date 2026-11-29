// components/Layout.tsx
"use client";

import {
  SidebarVisibilityProvider,
  useSidebarVisibility
} from "@/contexts/sidebar";
// Removed imports for deleted features
import { useIsMobile } from "@/hooks/use-mobile";
import { PanelLeft } from "lucide-react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import GoogleOneTap from "./auth/GoogleOneTap";
import { Footer } from "./navigation/Footer";
import { GlobalNav } from "./navigation/GlobalNav";
import { NavSidebar } from "./navigation/NavSidebar";
import { Button } from "./ui/button";
import { SidebarProvider, useSidebar } from "./ui/sidebar";

interface LayoutProps {
  children: ReactNode;
}

// Mobile sidebar trigger component
function MobileSidebarTrigger() {
  const { toggleSidebar } = useSidebar();
  const isMobile = useIsMobile();
  const pathname = usePathname();

  // Only show on mobile
  if (!isMobile) {
    return null;
  }

  // Show on dashboard and settings pages
  const shouldShowOnAppPages =
    pathname === "/dashboard" || pathname === "/settings";

  if (!shouldShowOnAppPages) {
    return null;
  }

  return (
    <Button
      variant="outline"
      size="icon"
      className="fixed top-4 left-4 z-50 h-10 w-10 bg-white shadow-none hover:bg-gray-50 md:hidden"
      onClick={toggleSidebar}
      aria-label="Open sidebar"
    >
      <PanelLeft className="h-5 w-5" />
    </Button>
  );
}

// Inner layout component that has access to sidebar visibility context
function InnerLayout({ children }: LayoutProps) {
  const { data: session, status } = useSession();
  const { showSidebar } = useSidebarVisibility();
  const pathname = usePathname();
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);

  // Ensure OneTap is only rendered on the client to avoid hydration errors
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Google One Tap handler functions
  const handleOneTapSuccess = () => {
    router.push("/dashboard");
  };

  const handleOneTapError = () => {};

  // Determine current page type - simplest and most direct approach
  const isLoginPage = pathname === "/login";
  const isAppPage =
    pathname === "/dashboard" ||
    pathname === "/settings" ||
    pathname?.startsWith("/dashboard/") ||
    pathname?.startsWith("/settings/");

  // Determine whether to show One Tap (client-side only, unauthenticated, not on login page)
  // Temporarily disabled due to issues
  const shouldShowOneTap = false; // isClient && status === "unauthenticated" && !isLoginPage;

  // If it is the login page, do not show nav or footer
  if (isLoginPage) {
    return <main>{children}</main>;
  }

  // Before client-side loading completes, avoid rendering errors
  if (!isClient) {
    // Pre-determine layout type based on path to avoid content overlap
    if (isAppPage) {
      return (
        <SidebarProvider
          defaultOpen={true}
          className="h-screen overflow-hidden"
        >
          <NavSidebar />
          <main className="min-w-0 flex-1 overflow-auto">{children}</main>
        </SidebarProvider>
      );
    }

    // Other pages show global nav layout
    return (
      <>
        <GlobalNav />
        <main>{children}</main>
        <Footer />
      </>
    );
  }

  // Handle loading state to ensure hydration consistency
  if (status === "loading") {
    // For app pages, show sidebar layout during loading (assuming user is logged in)
    if (isAppPage) {
      return (
        <SidebarProvider
          defaultOpen={true}
          className="h-screen overflow-hidden"
        >
          {showSidebar && <NavSidebar />}
          <main className="min-w-0 flex-1 overflow-auto">{children}</main>
        </SidebarProvider>
      );
    }

    // For other pages, show GlobalNav layout during loading
    return (
      <>
        <GlobalNav />
        <main>{children}</main>
        <Footer />
      </>
    );
  }

  // If it is an app page and user is logged in, show sidebar navigation
  if (isAppPage && session) {
    return (
      <SidebarProvider defaultOpen={true} className="h-screen overflow-hidden">
        {/* Sidebar: controlled by showSidebar on desktop, always rendered as Sheet on mobile */}
        {showSidebar && <NavSidebar />}
        {/* On mobile, NavSidebar must be rendered even when showSidebar is false to provide Sheet functionality */}
        {!showSidebar && (
          <div className="md:hidden">
            <NavSidebar />
          </div>
        )}
        <main className="relative min-w-0 flex-1 overflow-auto">
          <MobileSidebarTrigger />
          {children}
        </main>
      </SidebarProvider>
    );
  }

  // Other pages, show GlobalNav and Footer
  return (
    <>
      {shouldShowOneTap && (
        <GoogleOneTap
          onSuccess={handleOneTapSuccess}
          onError={handleOneTapError}
        />
      )}
      <GlobalNav />
      <main>{children}</main>
      <Footer />
    </>
  );
}

// Main layout component that provides the sidebar visibility context
export function Layout(props: LayoutProps) {
  return (
    <SidebarVisibilityProvider>
      <InnerLayout {...props} />
    </SidebarVisibilityProvider>
  );
}
