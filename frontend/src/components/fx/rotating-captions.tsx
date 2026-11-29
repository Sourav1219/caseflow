"use client";

/**
 * One line of text at a time: the old one slides up and out as the next rises in.
 * Source: Skiper UI "skiper62 Loop animation hook" (https://skiper-ui.com, free tier; attribution
 * to Skiper UI required by its licence). Adapted: typed, theme colours from the parent, screen
 * readers get the whole list once, and it stays on the first line for reduced motion.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { ease, usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function RotatingCaptions({
  captions,
  delay = 3200,
  className,
}: {
  captions: string[];
  delay?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % captions.length), delay);
    return () => clearInterval(timer);
  }, [reduced, delay, captions.length]);

  return (
    <div className={cn("relative", className)}>
      <ul className="sr-only">
        {captions.map((caption) => (
          <li key={caption}>{caption}</li>
        ))}
      </ul>
      <div aria-hidden className="relative h-14 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={index}
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "-100%" }}
            transition={{ duration: 0.45, ease: ease.easeOut }}
          >
            {captions[reduced ? 0 : index]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
