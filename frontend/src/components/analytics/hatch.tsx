/** Hatch: a 45° line texture for closed days (an SVG pattern, not a gradient), filling its parent. */
import { useId } from "react";

import { cn } from "@/lib/utils";

export function Hatch({ className, gap = 6 }: { className?: string; gap?: number }) {
  const id = useId();
  return (
    <svg aria-hidden className={cn("absolute inset-0 size-full text-line-strong", className)}>
      <defs>
        <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={gap} stroke="currentColor" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
