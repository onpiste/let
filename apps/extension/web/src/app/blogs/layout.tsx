import type { PropsWithChildren } from "react";

export default function BlogLayout({ children }: PropsWithChildren) {
  return (
    <div className="container mx-auto flex max-w-[1280px] items-center justify-between px-4">
      {children}
    </div>
  );
}
