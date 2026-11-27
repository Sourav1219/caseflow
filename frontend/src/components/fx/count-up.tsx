"use client";

/**
 * CountUp: counts a number up when it scrolls into view (dashboard figures, landing stats).
 * Source pattern: React Bits "Count Up" — https://reactbits.dev/text-animations/count-up
 * Adapted: TypeScript, Intl formatting (en-IN), writes straight to the DOM (no re-render per frame),
 * and shows the final value immediately when reduced motion is on.
 */
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { duration as durationTokens, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface CountUpProps {
  value: number;
  from?: number;
  /** Seconds. */
  seconds?: number;
  decimals?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}

export function CountUp({
  value,
  from = 0,
  seconds = durationTokens.slow * 2,
  decimals = 0,
  className,
  prefix = "",
  suffix = "",
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion() ?? false;
  const format = (n: number) =>
    `${prefix}${n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) {
      el.textContent = format(value);
      return;
    }
    if (!inView) return;
    const controls = animate(from, value, {
      duration: seconds,
      ease: ease.easeOut,
      onUpdate: (latest) => {
        el.textContent = format(latest);
      },
    });
    return () => controls.stop();
    // `format` only depends on the props already listed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduced, value, from, seconds, decimals, prefix, suffix]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {format(reduced ? value : from)}
    </span>
  );
}
