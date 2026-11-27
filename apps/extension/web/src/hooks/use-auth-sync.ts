import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect } from "react";

const AUTH_SYNC_KEY = "auth_sync_status";

export function useAuthSync() {
  const router = useRouter();
  const { data: session } = useSession();

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === AUTH_SYNC_KEY && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          if (data.status === "logged_out" && session) {
            router.push("/login");
          }
        } catch {}
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [router, session]);

  const syncLogout = () => {
    // Clear old value first
    localStorage.removeItem(AUTH_SYNC_KEY);
    // Set new value with timestamp to ensure uniqueness each time
    localStorage.setItem(
      AUTH_SYNC_KEY,
      JSON.stringify({
        status: "logged_out",
        timestamp: Date.now(),
      }),
    );
  };

  return { syncLogout };
}
