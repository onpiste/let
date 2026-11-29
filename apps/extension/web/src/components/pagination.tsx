import { page_routes } from "@/lib/routes-config";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";

function getPreviousNext(path: string) {
  const index = page_routes.findIndex(({ href }) => href === `/${path}`);
  return {
    prev: page_routes[index - 1],
    next: page_routes[index + 1]
  };
}
export default function Pagination({ pathname }: { pathname: string }) {
  const res = getPreviousNext(pathname);

  return (
    <div className="flex items-center justify-between py-5 sm:py-7">
      <div>
        {res.prev && (
          <Link
            className="flex items-center gap-2 px-1 text-sm no-underline"
            href={`/docs${res.prev.href}`}
          >
            <ChevronLeftIcon className="h-[1.1rem] w-[1.1rem]" />
            <p>{res.prev.title}</p>
          </Link>
        )}
      </div>
      <div>
        {res.next && (
          <Link
            className="flex items-center gap-2 px-1 text-sm no-underline"
            href={`/docs${res.next.href}`}
          >
            <p>{res.next.title}</p>
            <ChevronRightIcon className="h-[1.1rem] w-[1.1rem]" />
          </Link>
        )}
      </div>
    </div>
  );
}
