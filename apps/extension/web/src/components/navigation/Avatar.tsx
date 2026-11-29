"use client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { BRAND_CONFIG } from "@/config/brand.config";
import { useAuthSync } from "@/hooks/use-auth-sync";
import { CreditCard, Crown, HelpCircle, LogOut, User } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Image from "next/image";
import { useRouter } from "next/navigation";

export function Avatar() {
  const router = useRouter();
  const { data: session } = useSession();
  const { syncLogout } = useAuthSync();
  const user = session?.user;

  const handleSignOut = () => {
    syncLogout();
    signOut({ callbackUrl: "/" });
  };

  function navigateToAccount() {
    router.push("/settings?tab=account");
  }

  function navigateToUsage() {
    router.push("/settings?tab=usage");
  }

  function navigateToBilling() {
    router.push("/settings?tab=billing");
  }

  function navigateToHelp() {
    window.open(BRAND_CONFIG.url.discord, "_blank");
  }

  if (!session?.user) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center space-x-3 hover:opacity-80">
          {user?.image ? (
            <Image
              src={user.image}
              alt={user.name || "User"}
              className="h-8 w-8 rounded-md"
              width={32}
              height={32}
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 dark:bg-gray-700">
              <User className="h-4 w-4 text-gray-500 dark:text-gray-400" />
            </div>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded">
            {user?.image ? (
              <Image
                src={user.image}
                alt={user.name || "User"}
                className="h-8 w-8 object-cover"
                width={32}
                height={32}
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 dark:bg-gray-700">
                <User className="h-4 w-4 text-gray-500 dark:text-gray-400" />
              </div>
            )}
          </div>
          <div>
            <p className="text-sm">{user?.name || "User"}</p>
            <p className="text-xs text-muted-foreground">
              {user?.email && (
                <span className="inline-block max-w-[150px] truncate">
                  {user.email}
                </span>
              )}
            </p>
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="flex cursor-pointer items-center gap-2"
          onClick={navigateToAccount}
        >
          <User className="h-4 w-4" />
          <span>Account</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          className="flex cursor-pointer items-center gap-2"
          onClick={navigateToUsage}
        >
          <Crown className="h-4 w-4" />
          <span>Usage</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          className="flex cursor-pointer items-center gap-2"
          onClick={navigateToBilling}
        >
          <CreditCard className="h-4 w-4" />
          <span>Billing</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          className="flex cursor-pointer items-center gap-2"
          onClick={navigateToHelp}
        >
          <HelpCircle className="h-4 w-4" />
          <span>Get Help (Discord)</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="group flex cursor-pointer items-center gap-2"
          onClick={handleSignOut}
        >
          <LogOut className="h-4 w-4 text-blue-600 group-hover:text-blue-600" />
          <span className="text-blue-600 group-hover:text-blue-600">
            Log out
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
