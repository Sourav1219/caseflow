"use client";

/**
 * TextRoll: on hover the letters roll up and a copy rolls in from below, letter by letter.
 * Good for navigation links and the primary call to action on public pages.
 * Source: Skiper UI "skiper58 Text roll navigation" — https://skiper-ui.com (free tier; attribution to
 * Skiper UI required by its licence). Adapted: TypeScript props, `motion/react` instead of
 * framer-motion, screen readers hear the text once, plain text when reduced motion is on.
 */
import { motion } from "motion/react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

const STAGGER = 0.025;

export interface TextRollProps {
  children: string;
  className?: string;
  /** Roll outward from the middle letter instead of left to right. */
  center?: boolean;
  /** Drive the roll from outside (e.g. the whole link is hovered); default: hovering the text. */
  active?: boolean;
}

export function TextRoll({ children, className, center = false, active }: TextRollProps) {
  const reduced = usePrefersReducedMotion();
  if (reduced) return <span className={className}>{children}</span>;

  const letters = children.split("");
  const delayFor = (i: number) => (center ? STAGGER * Math.abs(i - (letters.length - 1) / 2) : STAGGER * i);
  const row = (from: string, to: string) =>
    letters.map((letter, i) => (
      <motion.span
        key={i}
        className="inline-block whitespace-pre"
        variants={{ initial: { y: from }, hovered: { y: to } }}
        transition={{ duration: 0.32, ease: [0.65, 0, 0.35, 1], delay: delayFor(i) }}
      >
        {letter}
      </motion.span>
    ));

  return (
    <motion.span
      initial="initial"
      {...(active === undefined
        ? { whileHover: "hovered", whileFocus: "hovered" }
        : { animate: active ? "hovered" : "initial" })}
      className={cn("relative inline-block overflow-hidden align-bottom leading-[1.15]", className)}
    >
      <span className="sr-only">{children}</span>
      <span aria-hidden className="block">
        {row("0%", "-100%")}
      </span>
      <span aria-hidden className="absolute inset-0 block">
        {row("100%", "0%")}
      </span>
    </motion.span>
  );
}
