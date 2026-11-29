"use client";

/**
 * Pain score 0–10: a slider with an original face. As the score rises the mouth turns from a smile to a
 * grimace, the brows tilt, and the colours blend from the calm sage of "active" to the coral of
 * "urgent" (CSS color-mix of the theme's status tokens, so both themes work). Mouth and brows morph in
 * 200 ms; with reduced motion they jump.
 */
import { motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

const WORDS = [
  "No pain",
  "Very mild",
  "Mild",
  "Mild",
  "Moderate",
  "Moderate",
  "Moderate",
  "Severe",
  "Severe",
  "Very severe",
  "Worst possible",
];

function PainFace({ value }: { value: number }) {
  const t = value / 10;
  const mix = (a: string, b: string) => `color-mix(in oklab, var(${b}) ${Math.round(t * 100)}%, var(${a}))`;
  const curve = 14 - t * 28; // + smile, - frown
  const mouth = `M34 66 Q48 ${66 + curve} 62 66`;
  const brow = t * 6;
  const transition = { duration: 0.2, ease: "easeOut" } as const;

  return (
    <svg viewBox="0 0 96 96" className="size-20 shrink-0" aria-hidden>
      <circle
        cx={48}
        cy={48}
        r={42}
        style={{
          fill: mix("--status-active-bg", "--status-urgent-bg"),
          stroke: mix("--status-active-text", "--status-urgent-text"),
        }}
        strokeWidth={2.5}
      />
      <g
        style={{ stroke: mix("--status-active-text", "--status-urgent-text"), fill: "none" }}
        strokeWidth={2.5}
        strokeLinecap="round"
      >
        <motion.path animate={{ d: `M28 ${32 - brow / 2} L40 ${32 + brow / 2}` }} transition={transition} />
        <motion.path animate={{ d: `M56 ${32 + brow / 2} L68 ${32 - brow / 2}` }} transition={transition} />
        <motion.path animate={{ d: mouth }} transition={transition} />
      </g>
      <g style={{ fill: mix("--status-active-text", "--status-urgent-text") }}>
        <circle cx={35} cy={44} r={3.2} />
        <circle cx={61} cy={44} r={3.2} />
      </g>
    </svg>
  );
}

export function PainScale({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const shown = value ?? 0;
  return (
    <div className="flex items-center gap-5">
      <PainFace value={shown} />
      <div className="min-w-0 flex-1">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <p className="text-sm text-ink-body">
            {value === null ? (
              <span className="text-ink-muted">Not recorded</span>
            ) : (
              <>
                <span className="font-display text-3xl text-ink-heading tabular-nums">{value}</span>
                <span className="text-ink-muted">/10 · {WORDS[value]}</span>
              </>
            )}
          </p>
          {value === null ? null : (
            <Button type="button" size="xs" variant="ghost" onClick={() => onChange(null)}>
              Clear
            </Button>
          )}
        </div>
        <Slider
          min={0}
          max={10}
          step={1}
          value={[shown]}
          onValueChange={([next]) => onChange(next ?? 0)}
          aria-label="Pain score, 0 to 10"
        />
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-ink-muted">
          <span>0</span>
          <span>5</span>
          <span>10</span>
        </div>
      </div>
    </div>
  );
}
