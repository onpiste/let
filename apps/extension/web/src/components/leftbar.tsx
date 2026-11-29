import { ScrollArea } from "@/components/ui/scroll-area";

import DocsMenu from "./docs-menu";

export function Leftbar() {
  return (
    <aside className="sticky top-16 hidden h-[94.5vh] min-w-[230px] flex-[1] flex-col overflow-y-auto md:flex">
      <ScrollArea className="py-4">
        <DocsMenu />
      </ScrollArea>
    </aside>
  );
}
