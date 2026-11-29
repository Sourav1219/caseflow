/**
 * LightLines: thin vertical hairlines with short beams of colour sliding down them.
 * Original code in the style of VengeanceUI's "Light Lines" hero background, rebuilt for Sage and
 * paper: flat sage beams on --line-soft hairlines (no glow, blur or gradient). CSS-only (transform
 * animations), decorative (aria-hidden); with reduced motion the beams stop and only the lines stay.
 * `tone="inverse"` is for dark `bg-inverse` panels.
 */
import { cn } from "@/lib/utils";

export function LightLines({
  className,
  columns = 12,
  tone = "default",
}: {
  className?: string;
  columns?: number;
  tone?: "default" | "inverse";
}) {
  const inverse = tone === "inverse";
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {Array.from({ length: columns }, (_, i) => {
        const seconds = 7 + ((i * 5) % 6); // 7-12 s, deterministic so server and client match
        const offset = -((i * 2.3) % seconds); // start mid-flight instead of all at the top
        return (
          <span
            key={i}
            className={cn(
              "absolute inset-y-0 w-px",
              inverse ? "bg-on-inverse-line" : "bg-line-soft",
              i % 2 === 1 && "hidden sm:block",
            )}
            style={{ left: `${((i + 0.5) / columns) * 100}%` }}
          >
            {i % 3 !== 2 ? (
              <span
                className={cn(
                  "absolute top-0 left-0 h-32 w-px animate-beam motion-reduce:hidden",
                  inverse ? "bg-on-inverse-accent/70" : "bg-sage/70",
                )}
                style={{ animationDuration: `${seconds}s`, animationDelay: `${offset}s` }}
              />
            ) : null}
          </span>
        );
      })}
    </div>
  );
}
