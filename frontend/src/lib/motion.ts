"use client";

/**
 * Motion system: tokens, variants and the reduced-motion hook.
 *
 * Usage (always import from "motion/react", never "framer-motion"):
 *   const { variants } = useReducedMotionSafe();
 *   <motion.div variants={variants.fadeUp} initial="hidden" animate="visible" />
 *
 * Inside the app keep animations subtle (150-300 ms, `duration.fast` / `duration.base`) and never
 * block typing. `duration.slow` is for public pages (landing, about, login) only.
 * When the user prefers reduced motion every preset collapses to a short opacity-only fade.
 */
import { useReducedMotion, type Transition, type Variants } from "motion/react";

import { useMounted } from "@/hooks/use-mounted";

/** Durations in seconds. */
export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.6,
} as const;

/** Easing curves (cubic-bezier control points). */
export const ease = {
  easeOut: [0.16, 1, 0.3, 1],
  easeInOut: [0.65, 0, 0.35, 1],
} as const;

/** Spring presets. */
export const spring = {
  soft: { type: "spring", stiffness: 170, damping: 22 },
  snappy: { type: "spring", stiffness: 420, damping: 32 },
  bouncy: { type: "spring", stiffness: 300, damping: 16 },
} as const satisfies Record<string, Transition>;

/** Reveal-on-scroll defaults: animate once, slightly before the element is fully in view. */
export const viewportOnce = { once: true, margin: "-60px" } as const;

const base: Transition = { duration: duration.base, ease: ease.easeOut };

/** Variant sets. Use the keys `hidden` / `visible` (and `exit` inside AnimatePresence). */
export const motionPresets = {
  fadeIn: {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: base },
    exit: { opacity: 0, transition: { duration: duration.fast } },
  },
  fadeUp: {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: base },
    exit: { opacity: 0, y: 8, transition: { duration: duration.fast } },
  },
  scaleIn: {
    hidden: { opacity: 0, scale: 0.96 },
    visible: { opacity: 1, scale: 1, transition: base },
    exit: { opacity: 0, scale: 0.98, transition: { duration: duration.fast } },
  },
  /** Put on a parent: its children (using any preset) animate one after another. */
  staggerChildren: {
    hidden: {},
    visible: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
  },
  slideInFromRight: {
    hidden: { opacity: 0, x: 32 },
    visible: { opacity: 1, x: 0, transition: base },
    exit: { opacity: 0, x: 32, transition: { duration: duration.fast } },
  },
  /** Route/page content: fade + 8 px rise. */
  pageTransition: {
    hidden: { opacity: 0, y: 8 },
    visible: { opacity: 1, y: 0, transition: base },
    exit: { opacity: 0, y: -8, transition: { duration: duration.fast } },
  },
} satisfies Record<string, Variants>;

export type MotionPresets = typeof motionPresets;
export type MotionPresetName = keyof MotionPresets;

/** Keep only opacity (and a short fade) from a variants object: no movement, scale or stagger. */
export function toOpacityOnly(variants: Variants): Variants {
  const out: Variants = {};
  for (const [key, value] of Object.entries(variants)) {
    if (typeof value !== "object" || value === null) {
      out[key] = value;
      continue;
    }
    out[key] = {
      ...("opacity" in value ? { opacity: value.opacity } : {}),
      transition: { duration: duration.fast },
    };
  }
  return out;
}

const reducedPresets = Object.fromEntries(
  Object.entries(motionPresets).map(([name, variants]) => [name, toOpacityOnly(variants)]),
) as MotionPresets;

/**
 * Returns the motion presets that are safe for the user's settings.
 * `reduced` is true when the OS asks for reduced motion; `variants` is then opacity-only.
 */
export function useReducedMotionSafe(): { reduced: boolean; variants: MotionPresets } {
  const reduced = usePrefersReducedMotion();
  return { reduced, variants: reduced ? reducedPresets : motionPresets };
}

/**
 * True when the user prefers reduced motion, but only after hydration. The server can't know the
 * setting, so the first client render must match the server's (animated) markup; switching after
 * mount avoids hydration mismatches. Use this instead of motion's useReducedMotion in components
 * that render different markup for reduced motion.
 */
export function usePrefersReducedMotion(): boolean {
  const prefers = useReducedMotion() ?? false;
  const mounted = useMounted();
  return mounted && prefers;
}
