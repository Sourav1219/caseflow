"use client";

/**
 * AnimatedNumber: digits roll smoothly to a new value (vitals, counts, dashboard figures) and roll up
 * from zero the first time the number scrolls into view.
 * Built on NumberFlow (https://number-flow.barvian.me, MIT), the library Skiper UI's "skiper37
 * Animated number" uses; written for this project instead of copying that demo's hard-coded colours.
 * NumberFlow respects prefers-reduced-motion by itself (it then just swaps the value).
 */
import NumberFlow, { type Format } from "@number-flow/react";
import { useInView } from "motion/react";
import { useRef } from "react";

import { cn } from "@/lib/utils";

export interface AnimatedNumberProps {
  value: number;
  /** Intl.NumberFormat options, e.g. { maximumFractionDigits: 1 } or { style: "percent" }. */
  format?: Format;
  prefix?: string;
  suffix?: string;
  className?: string;
  /** Start from 0 and count up when first visible (default true). */
  countOnView?: boolean;
}

export function AnimatedNumber({
  value,
  format,
  prefix,
  suffix,
  className,
  countOnView = true,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px 0px" });
  const shown = countOnView && !inView ? 0 : value;

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      <NumberFlow value={shown} format={format} locales="en-IN" prefix={prefix} suffix={suffix} />
    </span>
  );
}
