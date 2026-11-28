"use client";

/**
 * MouseFollowCard: a card in which a soft sage dot trails the mouse on a spring.
 * Source: Skiper UI "skiper61 Mouse follow animations" (SpringMouseFollow) — https://skiper-ui.com
 * (free tier; attribution to Skiper UI required by its licence). Adapted: the follower sits behind the
 * content in the theme's --accent-soft (flat colour, no glow), only for a real mouse (not touch), and
 * is left out for reduced motion. Card surface = the guide's card + hairline.
 */
import { motion, useSpring } from "motion/react";
import type { PointerEvent, ReactNode } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Skiper's spring: light and slightly bouncy. */
const SPRING = { mass: 0.1, damping: 10, stiffness: 131 };

export function MouseFollowCard({ children, className }: { children: ReactNode; className?: string }) {
  const x = useSpring(0, SPRING);
  const y = useSpring(0, SPRING);
  const opacity = useSpring(0, SPRING);
  const scale = useSpring(0, SPRING);
  const reduced = usePrefersReducedMotion();

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    x.set(event.clientX - box.left);
    y.set(event.clientY - box.top);
  };
  const show = (on: boolean) => (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    opacity.set(on ? 1 : 0);
    scale.set(on ? 1 : 0);
  };

  return (
    <div
      onPointerMove={move}
      onPointerEnter={show(true)}
      onPointerLeave={show(false)}
      className={cn(
        "relative isolate overflow-hidden rounded-lg border border-line bg-card shadow-highlight",
        className,
      )}
    >
      {reduced ? null : (
        <motion.span
          aria-hidden
          style={{ x, y, opacity, scale }}
          className="pointer-events-none absolute top-0 left-0 -z-10 -mt-14 -ml-14 size-28 rounded-full bg-accent-soft"
        />
      )}
      {children}
    </div>
  );
}
