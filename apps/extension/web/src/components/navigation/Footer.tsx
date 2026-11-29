"use client";

import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand.config";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="w-full bg-gray-200 text-foreground dark:bg-gray-800">
      <div className="container mx-auto max-w-[1280px] px-6 py-20">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-12">
          {/* Column 1: Logo, social media, copyright info */}
          <div className="flex flex-col gap-6">
            <Link href="/" className="flex">
              <img
                src="/static/logo.webp"
                alt={BRAND_CONFIG.name}
                className="mr-1 h-[30px] w-[30px]"
              />
              <span className="text-2xl font-normal">{BRAND_CONFIG.name}</span>
            </Link>

            <div className="flex gap-4">
              <Link
                href={BRAND_CONFIG.url.discord}
                target="_blank"
                className="transition-opacity hover:opacity-80"
              >
                <img
                  src="/static/icons/SocialIcons-discord.svg"
                  alt="Discord"
                  className="h-6 w-6"
                />
              </Link>
              <Link
                href={BRAND_CONFIG.social.twitter.url}
                target="_blank"
                className="transition-opacity hover:opacity-80"
              >
                <img
                  src="/static/icons/SocialIcons-x.svg"
                  alt="X (Twitter)"
                  className="h-6 w-6"
                />
              </Link>
              <Link
                href={BRAND_CONFIG.social.linkedin.url}
                target="_blank"
                className="transition-opacity hover:opacity-80"
              >
                <img
                  src="/static/icons/SocialIcons-linkedin.svg"
                  alt="LinkedIn"
                  className="h-6 w-6"
                />
              </Link>
            </div>

            <Button
              className="w-fit rounded-md"
              onClick={() =>
                window.open(BRAND_CONFIG.url.chromeExtension, "_blank")
              }
            >
              Install Extension
            </Button>

            <div className="cursor-block text-sm opacity-90">
              {BRAND_CONFIG.copyright.text}
            </div>
          </div>

          {/* Column 3: Legal & Policies */}
          <div className="flex flex-col gap-4">
            <h3 className="text-lg">Legal & policies</h3>
            <div className="flex flex-col gap-3 text-sm">
              <Link
                href="/privacy-policy"
                className="transition-opacity hover:opacity-80"
              >
                Privacy policy
              </Link>
              <Link
                href="/terms-of-service"
                className="transition-opacity hover:opacity-80"
              >
                Terms and conditions
              </Link>
              <Link
                href="/cookies"
                className="transition-opacity hover:opacity-80"
              >
                Cookie policy
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
