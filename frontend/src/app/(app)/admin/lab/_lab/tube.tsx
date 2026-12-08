/**
 * Tube: one booking drawn as a test tube whose fill level follows the patient's day: empty when
 * booked, a third once they arrive and wait, two thirds (gently moving) while with the doctor, full
 * once seen. A missed booking is a dashed, empty tube with a slash. The level carries the state, so
 * it never depends on colour alone. Our own drawing for the dashboard lab.
 */
import { cn } from "@/lib/utils";

import type { TubeState } from "./sample";

const LEVEL: Record<TubeState, number> = { booked: 0, waiting: 34, with: 68, seen: 100, missed: 0 };

export function Tube({ state, className }: { state: TubeState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative block overflow-hidden rounded-pill border bg-card",
        state === "missed" ? "border-dashed border-line-strong" : "border-line-strong",
        state === "seen" && "border-chart-1 dark:border-chart-1/45",
        className,
      )}
    >
      <span
        className={cn(
          "absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
          // Pine turns pale in dark mode: toned down there, so a rack of tubes is never a bright block.
          state === "waiting" ? "bg-chart-3 dark:bg-chart-3/70" : "bg-chart-1 dark:bg-chart-1/45",
          state === "with" && "motion-safe:animate-[lab-slosh_2.8s_ease-in-out_infinite]",
        )}
        style={{ height: `${LEVEL[state]}%` }}
      />
      {state === "missed" ? (
        <span className="absolute top-1/2 left-1/2 h-[140%] w-px -translate-1/2 rotate-[30deg] bg-line-strong" />
      ) : null}
    </span>
  );
}

/** Keyframes the lab uses (kept here, not in globals.css, until a direction is approved). */
export function LabKeyframes() {
  return (
    <style>{`
      @keyframes lab-slosh { 0%, 100% { height: 62%; } 50% { height: 74%; } }
      @keyframes lab-pulse { 0% { transform: scale(1); opacity: .55; } 100% { transform: scale(2.4); opacity: 0; } }
      @keyframes lab-fade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes lab-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
    `}</style>
  );
}
