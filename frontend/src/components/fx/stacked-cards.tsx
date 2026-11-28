"use client";

/**
 * StackedCards: cards pin one after another while scrolling and the earlier ones shrink slightly
 * behind, like a stack being dealt (for "How it works" stories on public pages).
 * Source: Skiper UI "skiper16 Card stack scroll" — https://skiper-ui.com (free tier; attribution to
 * Skiper UI required by its licence). Adapted: takes any card content instead of images, theme
 * surfaces (card + hairline + shadow-card), no own Lenis wrapper (the marketing layout's
 * LenisProvider already handles smooth scroll), typed MotionValue, plain list for reduced motion.
 */
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, type ReactNode } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface StackedCardItem {
  id: string;
  content: ReactNode;
}

function StackedCard({
  index,
  total,
  progress,
  children,
  className,
}: {
  index: number;
  total: number;
  progress: MotionValue<number>;
  children: ReactNode;
  className?: string;
}) {
  const targetScale = Math.max(0.85, 1 - (total - index - 1) * 0.05);
  const scale = useTransform(progress, [index / total, 1], [1, targetScale]);

  return (
    <div className="sticky top-0 flex h-svh items-center justify-center px-4">
      <motion.div
        style={{ scale, top: `calc(-6vh + ${index * 22}px)` }}
        className={cn(
          "relative flex h-[min(420px,68svh)] w-full max-w-3xl origin-top flex-col overflow-hidden rounded-lg border border-line bg-card p-8 shadow-card",
          className,
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function StackedCards({ items, cardClassName }: { items: StackedCardItem[]; cardClassName?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: container, offset: ["start start", "end end"] });

  // The scroll ref must stay attached in both branches: useScroll throws if its target never mounts.
  if (reduced) {
    return (
      <div ref={container} className="mx-auto grid max-w-3xl gap-6 px-4">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn("rounded-lg border border-line bg-card p-8 shadow-card", cardClassName)}
          >
            {item.content}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div ref={container} className="relative">
      {items.map((item, i) => (
        <StackedCard
          key={item.id}
          index={i}
          total={items.length}
          progress={scrollYProgress}
          className={cardClassName}
        >
          {item.content}
        </StackedCard>
      ))}
    </div>
  );
}
