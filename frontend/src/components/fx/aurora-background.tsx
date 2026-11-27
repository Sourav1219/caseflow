/**
 * AuroraBackground: slow-drifting blurred colour blobs behind hero content (public pages only).
 * Source pattern: Aceternity UI "Aurora Background" — https://ui.aceternity.com/components/aurora-background
 * Adapted: TypeScript, blobs use theme colours only, CSS-only animation (no "use client" needed)
 * that stops for reduced motion (`motion-reduce:animate-none` plus the global reduced-motion rule).
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function AuroraBackground({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-1/3 -left-1/4 size-[60%] animate-aurora rounded-full bg-primary/25 blur-3xl motion-reduce:animate-none" />
        <div className="absolute top-0 -right-1/4 size-[55%] animate-aurora rounded-full bg-glow/25 blur-3xl [animation-delay:-8s] motion-reduce:animate-none" />
        <div className="absolute -bottom-1/3 left-1/4 size-[50%] animate-aurora rounded-full bg-chart-2/20 blur-3xl [animation-delay:-15s] motion-reduce:animate-none" />
      </div>
      {children}
    </div>
  );
}
