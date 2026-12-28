import type { ReactNode } from "react";

/** Text inputs and text areas on the options page. */
export const field =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none";

/**
 * One group of settings, styled like a section of Runlet's own settings page
 * (apps/web/src/pages/settings): a serif title, a line on what it is for.
 */
export function Card({
  title,
  description,
  action,
  children
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-card rounded-2xl border border-border p-6 text-left">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="runlet-heading text-lg font-semibold text-foreground">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

/** A labelled setting with its control on the right. */
export function Row({
  label,
  hint,
  htmlFor,
  children
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="min-w-0">
        <label
          htmlFor={htmlFor}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
