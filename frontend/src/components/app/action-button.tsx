"use client";

/**
 * ActionButton: one button that morphs Idle → Working → Done (e.g. Save → Saving… → Saved ✓) and
 * resizes smoothly between labels. Use it for saves and completions that take a moment.
 * Technique from Watermelon UI "morphing-button" (layout spring + popLayout swaps,
 * https://ui.watermelon.sh), rebuilt on our Button with theme tokens and reduced-motion support.
 */
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { usePrefersReducedMotion } from "@/lib/motion";

type Phase = "idle" | "working" | "done";

export interface ActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "onClick" | "children" | "asChild"
> {
  /** The async work; the button shows "working" until it settles. */
  onAction: () => Promise<unknown>;
  children: ReactNode;
  workingLabel?: string;
  doneLabel?: string;
  /** How long the done state stays (ms). */
  doneFor?: number;
}

export function ActionButton({
  onAction,
  children,
  workingLabel = "Saving…",
  doneLabel = "Saved",
  doneFor = 1600,
  disabled,
  ...props
}: ActionButtonProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const reduced = usePrefersReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const run = async () => {
    if (phase !== "idle") return;
    setPhase("working");
    try {
      await onAction();
      setPhase("done");
      timer.current = setTimeout(() => setPhase("idle"), doneFor);
    } catch {
      setPhase("idle");
    }
  };

  const swap = reduced
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 8, filter: "blur(2px)" },
        animate: { opacity: 1, y: 0, filter: "blur(0px)" },
        exit: { opacity: 0, y: -8, filter: "blur(2px)" },
      };

  return (
    <Button {...props} disabled={disabled || phase === "working"} aria-live="polite" onClick={run}>
      <motion.span
        layout={!reduced}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        className="relative inline-flex items-center overflow-hidden"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={phase}
            {...swap}
            transition={{ duration: reduced ? 0 : 0.2 }}
            className="inline-flex items-center gap-2"
          >
            {phase === "working" && <Spinner />}
            {phase === "done" && <CheckIcon className="size-4" strokeWidth={2.5} />}
            {phase === "idle" ? children : phase === "working" ? workingLabel : doneLabel}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </Button>
  );
}
