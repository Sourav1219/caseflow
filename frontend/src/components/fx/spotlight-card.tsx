"use client";

/**
 * SpotlightCard: a card with a soft accent glow that follows the pointer.
 * Source pattern: Aceternity UI "Card Spotlight" — https://ui.aceternity.com/components/card-spotlight
 * Adapted: TypeScript, glow colour comes from the theme (--glow), pointer tracking is skipped
 * when reduced motion is on (a fixed soft glow shows on hover instead).
 */
import { useReducedMotion } from "motion/react";
import { useRef, type ComponentProps, type PointerEvent } from "react";

import { cn } from "@/lib/utils";

export function SpotlightCard({ className, children, onPointerMove, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion() ?? false;

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    const el = ref.current;
    if (!el || reduced) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(320px circle at var(--spot-x, 50%) var(--spot-y, 0%), color-mix(in oklab, var(--glow) 22%, transparent), transparent 70%)",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
