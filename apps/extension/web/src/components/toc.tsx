import { ScrollArea } from "@/components/ui/scroll-area";
import { getDocsTocs } from "@/lib/content";

import TocObserver from "./toc-observer";

export default async function Toc({ path }: { path: string }) {
  const tocs = await getDocsTocs(path);

  return (
    <div className="toc sticky top-16 hidden h-[95.95vh] min-w-[230px] flex-[1] py-8 lg:flex">
      <div className="flex w-full flex-col gap-3 pl-2">
        <h3 className="text-sm font-medium">On this page</h3>
        <ScrollArea className="pt-0.5 pb-4">
          <TocObserver data={tocs} />
        </ScrollArea>
      </div>
    </div>
  );
}
