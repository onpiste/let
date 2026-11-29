import clsx from "clsx";
import type { PropsWithChildren } from "react";

import { cn } from "@cot/extension-ui/lib/utils";

type NoteProps = PropsWithChildren & {
  title?: string;
  type?: "note" | "danger" | "warning" | "success";
};

export default function Note({
  children,
  title = "Note",
  type = "note"
}: NoteProps) {
  const noteClassNames = clsx({
    "dark:bg-stone-950/95 bg-stone-50": type === "note",
    "dark:bg-red-950 bg-red-100 border-red-200 dark:border-red-900":
      type === "danger",
    "dark:bg-blue-950 bg-blue-100 border-blue-200 dark:border-blue-900":
      type === "warning",
    "dark:bg-green-950 bg-green-100 border-green-200 dark:border-green-900":
      type === "success"
  });

  return (
    <div
      className={cn(
        "border rounded-md px-5 pb-0.5 text-sm tracking-wide",
        noteClassNames
      )}
    >
      <p className="-mb-2.5 font-bold">{title}:</p> {children}
    </div>
  );
}
