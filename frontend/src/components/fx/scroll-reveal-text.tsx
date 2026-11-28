"use client";

/**
 * ScrollRevealText: letters gather into place and brighten as the line scrolls into view.
 * For one statement line per public page, not for body text.
 * Source: Skiper UI "skiper31 Text Scroll animation" (variant 1) — https://skiper-ui.com (free tier;
 * attribution to Skiper UI required by its licence). Adapted: much calmer offsets (12px per letter
 * instead of 50px, no rotation), opacity from 0.15, heading colour from the theme, `motion/react`,
 * words never break mid-word, plain text for reduced motion.
 */
import { motion, useScroll, useTransform, type MotionValue, type UseScrollOptions } from "motion/react";
import { useRef, type ElementType } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

type ScrollOffset = NonNullable<UseScrollOptions["offset"]>;

function Letter({
  char,
  distance,
  progress,
}: {
  char: string;
  distance: number;
  progress: MotionValue<number>;
}) {
  const x = useTransform(progress, [0, 1], [distance * 12, 0]);
  const opacity = useTransform(progress, [0, 1], [0.15, 1]);
  return (
    <motion.span style={{ x, opacity }} className="inline-block whitespace-pre">
      {char}
    </motion.span>
  );
}

export function ScrollRevealText({
  text,
  as: Tag = "p",
  className,
  offset = ["start 0.9", "start 0.35"],
}: {
  text: string;
  as?: ElementType;
  className?: string;
  /** Scroll range over which the letters gather (motion's useScroll offset). */
  offset?: ScrollOffset;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset });

  const classes = cn("font-display text-ink-heading", className);
  // Keep the ref attached even without animation: useScroll throws if its target never mounts.
  if (reduced)
    return (
      <Tag ref={ref} className={classes}>
        {text}
      </Tag>
    );

  const chars = text.split("");
  const center = (chars.length - 1) / 2;
  let index = 0;

  return (
    <Tag ref={ref} className={classes} aria-label={text}>
      {text.split(" ").map((word, w, words) => (
        <span key={w} aria-hidden className="inline-block whitespace-nowrap">
          {(word + (w < words.length - 1 ? " " : "")).split("").map((char) => {
            const i = index++;
            return <Letter key={i} char={char} distance={i - center} progress={scrollYProgress} />;
          })}
        </span>
      ))}
    </Tag>
  );
}
