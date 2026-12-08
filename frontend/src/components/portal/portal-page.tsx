/** Heading for a portal page: large and friendly on phones. */
import type { ReactNode } from "react";

export function PortalPage({
  title,
  intro,
  action,
  children,
}: {
  title: string;
  intro?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl text-ink-heading sm:text-4xl">{title}</h2>
          {intro ? <p className="mt-1 text-sm text-ink-muted">{intro}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
