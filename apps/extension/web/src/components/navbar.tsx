import { MoveUpRightIcon } from "lucide-react";
import Link from "next/link";
import { SheetClose } from "@/components/ui/sheet";
import { BRAND_CONFIG } from "@/config/brand.config";
import { page_routes } from "@/lib/routes-config";
import Anchor from "./anchor";

const NAVLINKS = [
  {
    title: "Docs",
    href: `/docs${page_routes[0]?.href || ""}`,
    external: false,
  },
  {
    title: "Blog",
    href: "/blogs",
    external: false,
  },
  {
    title: "Features",
    href: "/#features",
    external: false,
  },
  {
    title: "Pricing",
    href: "/pricing",
    external: false,
  },
  {
    title: "Integrations",
    href: "/integrations",
    external: false,
  },
  {
    title: "Community",
    href: BRAND_CONFIG.url.discord,
    external: true,
  },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <svg
        viewBox="0 0 24 24"
        className="w-6 h-6 text-primary fill-current"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={BRAND_CONFIG.name}
      >
        <title>{BRAND_CONFIG.name}</title>
        <path d="M12 2L2 7v10c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-10-5zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V9h7V2.99c3.87 1.06 6.98 4.43 7.5 8.5H12v1.5z" />
      </svg>
      <h2 className="text-md font-bold">{BRAND_CONFIG.name}</h2>
    </Link>
  );
}

export function NavMenu({ isSheet = false }) {
  return (
    <>
      {NAVLINKS.map((item) => {
        const Comp = (
          <Anchor
            key={item.title + item.href}
            activeClassName="!text-primary md: font-medium"
            absolute
            className="flex items-center gap-1 dark:text-stone-300/85 text-stone-800"
            href={item.href}
          >
            {item.title}{" "}
            {item.external && <MoveUpRightIcon className="w-3 h-3 align-super" strokeWidth={3} />}
          </Anchor>
        );
        return isSheet ? (
          <SheetClose key={item.title + item.href} asChild>
            {Comp}
          </SheetClose>
        ) : (
          Comp
        );
      })}
    </>
  );
}
