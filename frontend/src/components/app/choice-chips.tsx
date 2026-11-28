"use client";

/**
 * ChoiceChips: multi-select pills (symptoms, review-of-systems findings, filters).
 * Selected chips turn into the guide's accent chip and a tick slides in; presses spring.
 * Technique from Watermelon UI "emoji-spree-choice-chips" (https://ui.watermelon.sh), made calm for a
 * clinic: no emoji particles, theme tokens only, keyboard accessible (real checkbox semantics via
 * aria-pressed buttons), instant changes for reduced motion.
 */
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon } from "lucide-react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface ChoiceOption {
  value: string;
  label: string;
}

export interface ChoiceChipsProps {
  options: ChoiceOption[];
  value: string[];
  onChange: (next: string[]) => void;
  /** Accessible name for the group, e.g. "Respiratory symptoms". */
  label: string;
  className?: string;
  /** Show "n selected" next to the group. */
  showCount?: boolean;
}

export function ChoiceChips({
  options,
  value,
  onChange,
  label,
  className,
  showCount = true,
}: ChoiceChipsProps) {
  const reduced = usePrefersReducedMotion();
  const spring = reduced ? { duration: 0 } : ({ type: "spring", stiffness: 420, damping: 30 } as const);

  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <div className={cn("space-y-2", className)}>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value.includes(option.value);
          return (
            <motion.button
              key={option.value}
              type="button"
              layout={!reduced}
              transition={spring}
              whileTap={reduced ? undefined : { scale: 0.95 }}
              aria-pressed={selected}
              onClick={() => toggle(option.value)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-pill border px-3.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                selected
                  ? "border-transparent bg-accent-soft text-accent-text"
                  : "border-line-strong bg-card text-ink-body hover:border-ink-muted/45 hover:text-ink-heading",
              )}
            >
              <AnimatePresence initial={false}>
                {selected && (
                  <motion.span
                    key="tick"
                    initial={reduced ? false : { width: 0, opacity: 0 }}
                    animate={{ width: "auto", opacity: 1 }}
                    exit={reduced ? undefined : { width: 0, opacity: 0 }}
                    transition={spring}
                    className="inline-flex overflow-hidden"
                  >
                    <CheckIcon className="size-3.5" strokeWidth={3} />
                  </motion.span>
                )}
              </AnimatePresence>
              {option.label}
            </motion.button>
          );
        })}
      </div>
      {showCount && (
        <p className="h-5 text-xs text-ink-muted" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={value.length}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="inline-block"
            >
              {value.length === 0 ? "None selected" : `${value.length} selected`}
            </motion.span>
          </AnimatePresence>
        </p>
      )}
    </div>
  );
}
