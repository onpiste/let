// src/contexts/sidebar.tsx

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";

type SidebarContextType =
  | {
      showSidebar: boolean;
      setShowSidebar: (show: boolean) => void;
      temporarilyHideSidebar: () => void;
      restoreSidebar: () => void;
    }
  | undefined;

const SidebarContext = createContext<SidebarContextType>(undefined);

export function SidebarVisibilityProvider({
  children
}: {
  children: React.ReactNode;
}) {
  const [showSidebar, setShowSidebar] = useState(true);
  const pathname = usePathname();

  // Check if we should show the sidebar based on route
  useEffect(() => {
    const handleRouteChange = (url: string) => {
      // Show sidebar on app pages (dashboard, settings)
      if (url.includes("dashboard") || url.includes("settings")) {
        setShowSidebar(true);
      } else {
        // Hide sidebar on other pages
        setShowSidebar(false);
      }
    };

    // Initial check
    if (pathname) {
      handleRouteChange(pathname);
    }
  }, [pathname]);

  const temporarilyHideSidebar = () => {
    setShowSidebar(false);
  };

  const restoreSidebar = () => {
    // Restore sidebar on app pages
    if (pathname?.includes("dashboard") || pathname?.includes("settings")) {
      setShowSidebar(true);
    } else {
      setShowSidebar(false);
    }
  };

  return (
    <SidebarContext.Provider
      value={{
        showSidebar,
        setShowSidebar,
        temporarilyHideSidebar,
        restoreSidebar
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebarVisibility = () => {
  const context = useContext(SidebarContext);
  if (context === undefined) {
    throw new Error(
      "useSidebarVisibility must be used within a SidebarVisibilityProvider"
    );
  }
  return context;
};
