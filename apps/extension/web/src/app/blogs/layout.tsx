import type { PropsWithChildren } from "react";

export default function BlogLayout({ children }: PropsWithChildren) {
  return (
    <div className="container mx-auto max-w-[1280px] flex items-center justify-between px-4">
      {children}
    </div>
  );
}
