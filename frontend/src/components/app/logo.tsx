import { ActivityIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** CaseFlow mark + wordmark. `inverse` is for dark `bg-inverse` sections. */
export function Logo({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        aria-hidden
        className={cn(
          "grid size-8 place-items-center rounded-md",
          inverse ? "bg-inverse-raised text-on-inverse" : "bg-accent-soft text-accent-text",
        )}
      >
        <ActivityIcon className="size-4" />
      </span>
      <span className={cn("font-display text-2xl leading-none", inverse && "text-on-inverse")}>CaseFlow</span>
    </span>
  );
}
