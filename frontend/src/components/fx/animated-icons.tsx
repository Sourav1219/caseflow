/**
 * Small animated icons.
 * ArrowIcon: a chevron whose shaft draws in when its button is hovered or focused.
 * Source: Skiper UI "skiper99 Animated icons 002" (ArrowIcon) — https://skiper-ui.com (free tier;
 * attribution to Skiper UI required by its licence). Adapted: reacts to the parent Button
 * (`group/button`), sized to sit in buttons, currentColor only, static for reduced motion.
 * MenuIcon: three bars that fold into a cross. EyeIcon: an eye with a slash that draws across it.
 * Sources: "skiper99 Animated icons 002" (MenuIcon; EyeIcon borrows its VolumeIcon slash).
 * Pure CSS, so no "use client" is needed.
 */
import { ChevronRightIcon, EyeIcon as LucideEyeIcon } from "lucide-react";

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

export function MenuIcon({ open }: { open: boolean }) {
  const bar =
    "absolute h-[1.5px] w-full rounded-full bg-current transition-[transform,opacity] duration-300 motion-reduce:transition-none";
  return (
    <span aria-hidden className="relative grid size-4 place-items-center">
      <span className={cn(bar, open ? "rotate-45" : "-translate-y-[5px]")} />
      <span className={cn(bar, open && "opacity-0")} />
      <span className={cn(bar, open ? "-rotate-45" : "translate-y-[5px]")} />
    </span>
  );
}

/** `crossed` = the password is hidden-away toggle state: a slash is drawn over the eye. */
export function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <span aria-hidden className="relative grid size-4 place-items-center">
      <LucideEyeIcon className="size-4" />
      <span
        className={cn(
          "absolute h-[1.5px] w-5 origin-left -rotate-45 rounded-full bg-current transition-transform duration-300 motion-reduce:transition-none",
          "top-[15px] left-px",
          crossed ? "scale-x-100" : "scale-x-0",
        )}
      />
    </span>
  );
}
