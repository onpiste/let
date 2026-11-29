import clsx from "clsx";
import { Children, type PropsWithChildren } from "react";

import { cn } from "@cot/extension-ui/lib/utils";

export function Stepper({ children }: PropsWithChildren) {
  const length = Children.count(children);

  return (
    <div className="flex flex-col">
      {Children.map(children, (child, index) => {
        return (
          <div
            className={cn(
              "border-l pl-9 ml-3 relative",
              clsx({
                "pb-5 ": index < length - 1
              })
            )}
          >
            <div className="font-code absolute -left-4 flex h-8 w-8 items-center justify-center rounded-md border bg-muted text-xs font-medium">
              {index + 1}
            </div>
            {child}
          </div>
        );
      })}
    </div>
  );
}

export function StepperItem({
  children,
  title
}: PropsWithChildren & { title?: string }) {
  return (
    <div className="pt-0.5">
      <h4 className="mt-0">{title}</h4>
      <div>{children}</div>
    </div>
  );
}
