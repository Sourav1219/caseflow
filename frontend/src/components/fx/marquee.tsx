/**
 * Marquee: an endless horizontal strip (logos, names) that pauses on hover.
 * Original code in the style of VengeanceUI's "Logo Slider": the content is rendered twice and the
 * track slides by half its width, so the loop is seamless. The copy is aria-hidden. With reduced
 * motion the strip stops and wraps onto several lines instead.
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Marquee({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("group/marquee flex overflow-hidden", className)}>
      <div className="flex w-max shrink-0 animate-marquee group-hover/marquee:[animation-play-state:paused] motion-reduce:w-full motion-reduce:animate-none">
        <div className="flex shrink-0 items-center motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center">
          {children}
        </div>
        <div aria-hidden className="flex shrink-0 items-center motion-reduce:hidden">
          {children}
        </div>
      </div>
    </div>
  );
}
