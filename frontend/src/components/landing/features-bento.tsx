"use client";

/**
 * Features as a bento grid. Each tile has a small looping illustration (feature-art.tsx) and a
 * button that opens its details in place: a plain CSS height reveal, not a library animation (the
 * project takes its motion-heavy pieces from Skiper UI only, and Skiper has no bento). One tile is
 * open at a time; the illustrations pause while the grid is off screen.
 */
import { MinusIcon, PlusIcon } from "lucide-react";
import { useInView } from "motion/react";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { FEATURES, type FeatureId } from "./content";
import { FEATURE_ART } from "./feature-art";

/** Grid placement of each tile (lg: 4 columns, md: 2). */
const SPAN: Record<FeatureId, string> = {
  wizard: "md:col-span-2 lg:row-span-2",
  "body-map": "lg:row-span-2",
  timeline: "",
  pdf: "",
  queue: "",
  portal: "",
  audit: "",
  themes: "",
};

export function FeaturesBento() {
  const [open, setOpen] = useState<FeatureId | null>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const inView = useInView(gridRef, { margin: "100px" });

  return (
    <ul
      ref={gridRef}
      data-paused={inView ? undefined : ""}
      className="grid grid-flow-dense gap-4 md:grid-cols-2 lg:grid-cols-4 [&[data-paused]_*]:[animation-play-state:paused]"
    >
      {FEATURES.map((feature) => {
        const expanded = open === feature.id;
        const Art = FEATURE_ART[feature.id];
        return (
          <li
            key={feature.id}
            className={cn(
              "relative flex flex-col overflow-hidden rounded-lg border border-line bg-card shadow-highlight",
              SPAN[feature.id],
            )}
          >
            <div className="min-h-44 flex-1 border-b border-line-soft bg-subtle/60">
              <Art />
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-sans text-base font-semibold text-ink-heading">{feature.title}</h3>
                  <p className="mt-1 text-sm text-ink-body">{feature.summary}</p>
                </div>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`feature-${feature.id}`}
                  onClick={() => setOpen(expanded ? null : feature.id)}
                  className="grid size-8 shrink-0 place-items-center rounded-full border border-line-strong text-ink-heading transition-colors hover:bg-subtle"
                >
                  {expanded ? <MinusIcon className="size-4" /> : <PlusIcon className="size-4" />}
                  <span className="sr-only">
                    {expanded ? "Hide" : "Show"} details: {feature.title}
                  </span>
                </button>
              </div>
              <div
                id={`feature-${feature.id}`}
                inert={!expanded}
                className={cn(
                  "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
                  expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                )}
              >
                <ul className="space-y-2 overflow-hidden text-sm text-ink-body">
                  {feature.details.map((detail, i) => (
                    <li key={detail} className={cn("flex gap-2", i === 0 && "pt-4")}>
                      <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-sage" />
                      {detail}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
