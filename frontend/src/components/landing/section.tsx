import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A full-width landing section. `tone="mist"` is the guide's alternate section colour.
 * Sections with an id can be focused (anchor links move focus there) and leave room for the navbar.
 */
export function Section({
  id,
  tone = "paper",
  className,
  innerClassName,
  children,
}: {
  id?: string;
  tone?: "paper" | "mist";
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn(
        "scroll-mt-24 py-20 outline-none focus-visible:shadow-none md:py-28",
        tone === "mist" && "bg-mist",
        className,
      )}
    >
      <div className={cn("mx-auto max-w-6xl px-4 sm:px-6", innerClassName)}>{children}</div>
    </section>
  );
}

/** Eyebrow (clay, the guide's allowed accent), display title and a short lede. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  lede,
  align = "start",
  className,
}: {
  /** Becomes `${id}-title`, the section's accessible name. */
  id?: string;
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  align?: "start" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      <p className="text-xs font-medium tracking-[0.16em] text-clay-text uppercase">{eyebrow}</p>
      <h2
        id={id ? `${id}-title` : undefined}
        className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-balance md:text-5xl"
      >
        {title}
      </h2>
      {lede ? <p className="mt-4 text-lg text-pretty text-ink-body">{lede}</p> : null}
    </div>
  );
}
