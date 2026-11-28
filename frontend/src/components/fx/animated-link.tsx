/**
 * AnimatedLink: a text link whose underline draws in on hover (three directions), with an
 * optional arrow for external links.
 * Source: Skiper UI "skiper40 CssLink" — https://skiper-ui.com (free tier; attribution to Skiper UI
 * required by its licence). Adapted: one typed component instead of six, theme colours only
 * (underline uses currentColor), the white mix-blend variants removed, reduced-motion fallback.
 * Pure CSS, so no "use client" is needed.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const DIRECTION = {
  /** Draws left to right, leaves to the right. */
  slide: "before:origin-right hover:before:origin-left",
  /** Draws right to left. */
  reverse: "before:origin-left hover:before:origin-right",
  /** Grows from the middle. */
  center: "before:origin-center",
} as const;

export interface AnimatedLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  direction?: keyof typeof DIRECTION;
  /** Opens in a new tab and shows a small arrow. */
  external?: boolean;
}

export function AnimatedLink({
  href,
  children,
  className,
  direction = "slide",
  external = false,
}: AnimatedLinkProps) {
  const classes = cn(
    "group relative inline-flex items-center gap-[0.3em] text-ink-heading no-underline transition-colors hover:text-clay-text",
    "before:pointer-events-none before:absolute before:-bottom-0.5 before:left-0 before:h-px before:w-full before:scale-x-0 before:bg-current before:content-['']",
    "before:transition-transform before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] hover:before:scale-x-100 focus-visible:before:scale-x-100",
    "motion-reduce:before:transition-none",
    DIRECTION[direction],
    className,
  );

  if (!external) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className={classes}>
      {children}
      <svg
        aria-hidden
        viewBox="0 0 10 10"
        fill="none"
        className="size-[0.55em] translate-y-0.5 opacity-60 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none"
      >
        <path
          d="M1.004 9.166 9.337.833m0 0v8.333m0-8.333H1.004"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
