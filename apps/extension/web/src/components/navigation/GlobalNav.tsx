import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand.config";
import { page_routes } from "@/lib/routes-config";
import { Menu, X } from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useRef, useState } from "react";
import { useClickAway } from "react-use";

import { cn } from "@cot/extension-ui/lib/utils";

import { Avatar } from "./Avatar";

export function GlobalNav() {
  const session = useSession();
  const router = useRouter();
  const isLoggedIn = !!session.data;
  const [isMobileMenuDisplayed, setIsMobileMenuDisplayed] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useClickAway(mobileMenuRef, (e: Event) => {
    if (!e.target) {
      return;
    }
    if (!menuButtonRef.current?.contains(e.target as Node)) {
      setIsMobileMenuDisplayed(false);
    }
  });

  const navLinkStyles =
    "group inline-flex h-10 w-max items-center justify-center rounded-md px-4 py-3 text-sm font-medium cursor-pointer transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none disabled:pointer-events-none disabled:opacity-50 data-[active]:bg-accent/50 data-[state=open]:bg-accent/50";

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white dark:border-gray-800">
      <div className="container mx-auto flex max-w-[1280px] items-center justify-between px-4">
        <div className="py-3">
          <Button
            ref={menuButtonRef}
            className="bg-secondary hover:bg-secondary/80 mr-4 h-9 w-9 md:hidden"
            onClick={() => setIsMobileMenuDisplayed((isOpen) => !isOpen)}
          >
            {isMobileMenuDisplayed ? <X /> : <Menu />}
          </Button>
        </div>

        <div className="flex flex-1 items-center gap-4 font-medium">
          <Link
            href={isLoggedIn ? "/dashboard" : "/"}
            className="flex h-[64px] items-center"
          >
            <img
              src="/static/logo.webp"
              alt={BRAND_CONFIG.name}
              className="mr-1 h-[30px] w-[30px]"
            />
            <span className="text-2xl font-normal">{BRAND_CONFIG.name}</span>
          </Link>

          <div className="hidden md:block">
            <nav className="relative flex items-center">
              <div className="py-3">
                <Link
                  href="/#features"
                  className={cn(navLinkStyles, "text-base")}
                >
                  Features
                </Link>
              </div>

              <div className="py-3">
                <Link
                  href="/pricing"
                  className={cn(navLinkStyles, "text-base")}
                >
                  Pricing
                </Link>
              </div>

              <div className="py-3">
                <Link
                  href="/integrations"
                  className={cn(navLinkStyles, "text-base")}
                >
                  Integrations
                </Link>
              </div>

              <div className="py-3">
                <a
                  href={BRAND_CONFIG.url.discord}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(navLinkStyles, "text-base")}
                >
                  Community
                </a>
              </div>
              <div className="py-3">
                <Link href="/blogs" className={cn(navLinkStyles, "text-base")}>
                  Blog
                </Link>
              </div>
            </nav>
          </div>
        </div>

        <div className="flex items-center gap-2 py-3">
          {isLoggedIn ? (
            <div className="hidden md:block">
              <Avatar />
            </div>
          ) : (
            <>
              <Button
                className="bg-secondary hover:bg-secondary/80 hidden text-primary md:block"
                onClick={() => router.push("/login")}
              >
                Log in
              </Button>
              <Button
                className="hidden bg-primary shadow-none hover:bg-primary/90 md:block"
                onClick={() => router.push("/login")}
              >
                Try for free
              </Button>
            </>
          )}
        </div>
        <div className="md:hidden">
          <Avatar />
        </div>
      </div>

      {isMobileMenuDisplayed && (
        <div
          ref={mobileMenuRef}
          className="absolute top-[64px] z-10 flex h-[calc(100vh-64px)] w-full flex-col gap-4 overflow-y-auto bg-white p-4 md:hidden"
        >
          <div className="flex flex-col gap-2 text-base">
            <Link
              href={`/docs${page_routes[0]?.href || ""}`}
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Docs
            </Link>

            <Link
              href="/blogs"
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Blog
            </Link>

            <Link
              href="/#features"
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Features
            </Link>

            <Link
              href="/pricing"
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Pricing
            </Link>

            <Link
              href="/integrations"
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Integrations
            </Link>

            <a
              href={BRAND_CONFIG.url.discord}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsMobileMenuDisplayed(false)}
              className="py-2"
            >
              Community
            </a>

            {!isLoggedIn && (
              <Link
                href="/login"
                onClick={() => setIsMobileMenuDisplayed(false)}
                className="py-2"
              >
                Log in / Sign up
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

const ListItem = React.forwardRef<
  React.ElementRef<"a">,
  React.ComponentPropsWithoutRef<"a">
>(({ className, title, children, ...props }, ref) => {
  return (
    <li>
      <a
        ref={ref}
        className={cn(
          "block select-none rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
          className
        )}
        {...props}
      >
        {/* Ensure title and children are handled appropriately if they exist in props */}
        {title && <div className="leading-none font-medium">{title}</div>}
        {children && (
          <p className="line-clamp-2 leading-snug text-foreground">
            {children}
          </p>
        )}
      </a>
    </li>
  );
});
ListItem.displayName = "ListItem";
