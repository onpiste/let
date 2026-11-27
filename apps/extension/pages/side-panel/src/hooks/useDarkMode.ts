import { useEffect, useState } from "react";

export default function useDarkMode(): boolean {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    } catch (_e) {
      return false;
    }
  });
  useEffect(() => {
    // Guard for environments without window.matchMedia
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const darkModeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);

    // Initialize state
    setIsDarkMode(darkModeMediaQuery.matches);

    // Use addEventListener/removeEventListener when available
    if (typeof darkModeMediaQuery.addEventListener === "function") {
      darkModeMediaQuery.addEventListener("change", handleChange);
      return () => darkModeMediaQuery.removeEventListener("change", handleChange);
    }

    // Fallback to legacy addListener/removeListener
    if (typeof (darkModeMediaQuery as any).addListener === "function") {
      (darkModeMediaQuery as any).addListener(handleChange);
      return () => (darkModeMediaQuery as any).removeListener(handleChange);
    }

    return undefined;
  }, []);

  return isDarkMode;
}
