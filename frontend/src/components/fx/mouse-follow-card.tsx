"use client";

/**
 * MouseFollowCard: a card in which a soft pine circle trails the mouse on a spring.
 * Source: Skiper UI "skiper61 Mouse follow animations" (SpringMouseFollow) — https://skiper-ui.com
 * (free tier; attribution to Skiper UI required by its licence). Adapted: the follower sits behind the
 * content as pine at 18% in light mode and 12% in dark mode, where pine is the pale button colour (flat
 * colour, no glow; it belongs with the pine-and-paper cards; text over it stays readable: headings 8.8:1,
 * body 6.7:1, muted 4.0:1 in light), only for a real mouse
 * (not touch), and is left out for reduced motion. Card surface = the guide's card + hairline. `as` sets
 * the element (a list item or a titled section) so the card keeps its meaning.
 */
import { motion, useSpring } from "motion/react";
import type { PointerEvent, ReactNode } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Skiper's spring: light and slightly bouncy. */
const SPRING = { mass: 0.1, damping: 10, stiffness: 131 };

export function MouseFollowCard({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "li" | "section";
}) {
  const x = useSpring(0, SPRING);
  const y = useSpring(0, SPRING);
  const opacity = useSpring(0, SPRING);
  const scale = useSpring(0, SPRING);
  const reduced = usePrefersReducedMotion();

  const move = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    x.set(event.clientX - box.left);
    y.set(event.clientY - box.top);
  };
  const show = (on: boolean) => (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    opacity.set(on ? 1 : 0);
    scale.set(on ? 1 : 0);
  };

  return (
    <Tag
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
          className="pointer-events-none absolute top-0 left-0 -z-10 -mt-14 -ml-14 size-28 rounded-full bg-pine/18 dark:bg-pine/12"
        />
      )}
      {children}
    </Tag>
  );
}
