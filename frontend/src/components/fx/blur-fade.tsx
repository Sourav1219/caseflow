"use client";

/**
 * BlurFade: fades (and slightly un-blurs) its children into view the first time they scroll in.
 * Source pattern: Magic UI "Blur Fade" — https://magicui.design/docs/components/blur-fade
 * Adapted: TypeScript, theme-agnostic (no colours), opacity-only when reduced motion is on.
 */
import { motion, useInView, type Variants } from "motion/react";
import { useRef, type ReactNode } from "react";

import { duration, ease, usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface BlurFadeProps {
  children: ReactNode;
  className?: string;
  /** Seconds to wait before starting (use it to stagger siblings). */
  delay?: number;
  /** Seconds. Public pages can use up to `duration.slow`. */
  seconds?: number;
  /** Pixels the content rises from. */
  yOffset?: number;
  blur?: string;
}

export function BlurFade({
  children,
  className,
  delay = 0,
  seconds = duration.slow,
  yOffset = 10,
  blur = "6px",
}: BlurFadeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduced = usePrefersReducedMotion();

  const variants: Variants = reduced
    ? { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: duration.fast } } }
    : {
        hidden: { opacity: 0, y: yOffset, filter: `blur(${blur})` },
        visible: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: { delay, duration: seconds, ease: ease.easeOut },
        },
      };

  return (
    <motion.div
      ref={ref}
      className={cn(className)}
      variants={variants}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
    >
      {children}
    </motion.div>
  );
}
