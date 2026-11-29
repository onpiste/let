import type { PropsWithChildren } from "react";

export function Typography({ children }: PropsWithChildren) {
  return (
    <div className="prose prose-zinc dark:prose-invert prose-code:font-code dark:prose-code:bg-stone-950/95 prose-code:bg-stone-50 prose-pre:bg-background prose-headings:scroll-m-20 prose-code:text-sm prose-code:leading-6 dark:prose-code:text-white prose-code:text-stone-800 prose-code:p-1 prose-code:rounded-md prose-code:border prose-img:rounded-md prose-img:border prose-code:before:content-none prose-code:after:content-none prose-code:px-1.5 w-[85vw] !min-w-full pt-2 sm:mx-auto sm:w-full">
      {children}
    </div>
  );
}
