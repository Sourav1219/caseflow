/**
 * Small animated icons.
 * ArrowIcon: a chevron whose shaft draws in when its button is hovered or focused.
 * Source: Skiper UI "skiper99 Animated icons 002" (ArrowIcon) — https://skiper-ui.com (free tier;
 * attribution to Skiper UI required by its licence). Adapted: reacts to the parent Button
 * (`group/button`), sized to sit in buttons, currentColor only, static for reduced motion.
 * Pure CSS, so no "use client" is needed.
 */
import { ChevronRightIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function ArrowIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-icon="inline-end"
      className={cn("relative grid size-4 place-items-center", className)}
    >
      <ChevronRightIcon className="size-4" />
      <span className="absolute top-1/2 right-[6px] h-[1.5px] w-2.5 origin-right -translate-y-1/2 scale-x-0 rounded-full bg-current transition-transform duration-300 ease-out group-hover/button:scale-x-100 group-focus-visible/button:scale-x-100 motion-reduce:transition-none" />
    </span>
  );
}
