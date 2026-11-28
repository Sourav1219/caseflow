"use client";

/**
 * "How it works": the four steps stacked down a line that draws itself as you scroll.
 * Source: Skiper UI "skiper19 Svg follow scroll" (stroke length driven by scroll progress with
 * motion's useScroll) — https://skiper-ui.com (free tier; attribution to Skiper UI required by its
 * licence). Adapted: a vertical line through the step nodes, the tip of the line sits at 65% of the
 * window height, and a step becomes active when the tip reaches its node, so the active card is
 * always fully on screen. No pinning (the page never stops moving), any window size works, and the
 * heading stays in view beside the steps on large screens (CSS sticky).
 * Pace: the line glides after the scroll on a soft, non-bouncing spring and the cards change over
 * ~700 ms with the page's ease-out curve, matching the other public-page animations.
 * Reduced motion: the line is drawn and every step is shown as active.
 */
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { STEPS } from "./content";
import { Section } from "./section";

/** Where on screen the line's tip sits (fraction of the window height). */
const TIP = 0.65;

interface Track {
  /** Line start/end inside the list, in px (first and last node centres). */
  top: number;
  height: number;
  /** Each node's position along the line, 0..1. */
  stops: number[];
}

export function HowItWorks() {
  const listRef = useRef<HTMLOListElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const reduced = usePrefersReducedMotion();
  const [track, setTrack] = useState<Track>({
    top: 0,
    height: 0,
    stops: STEPS.map((_, i) => i / (STEPS.length - 1)),
  });
  const [active, setActive] = useState(0);

  // Line runs from the first node centre to the last; measured so it follows the real card heights.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const centres = nodeRefs.current.map((node) => {
        if (!node) return 0;
        const box = node.getBoundingClientRect();
        return box.top + box.height / 2 - list.getBoundingClientRect().top;
      });
      const top = centres[0] ?? 0;
      const height = Math.max(1, (centres[centres.length - 1] ?? 0) - top);
      setTrack({ top, height, stops: centres.map((c) => (c - top) / height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // progress 0 when the line's start reaches the tip mark, 1 when its end does.
  const { scrollYProgress } = useScroll({
    target: lineRef,
    offset: [`start ${TIP * 100}%`, `end ${TIP * 100}%`],
  });
  // The drawn line trails the scroll by ~0.15 s and settles softly (over-damped: no bounce), so it
  // glides without falling behind a fast scroll.
  const drawn = useSpring(scrollYProgress, { stiffness: 200, damping: 30, mass: 0.4, restDelta: 0.0005 });
  const tipY = useTransform(drawn, (p) => p * track.height);

  // Steps follow the drawn line itself, so a card lights exactly as the line reaches its node.
  useMotionValueEvent(drawn, "change", (p) => {
    let reached = 0;
    track.stops.forEach((stop, i) => {
      // Within 2% (~10px, inside the node circle): a spring only creeps the last bit toward its
      // target, so an exact match would light the last step late.
      if (p >= stop - 0.02) reached = i;
    });
    setActive(reached);
  });

  const current = reduced ? STEPS.length - 1 : active;

  return (
    <Section id="how-it-works">
      <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs font-medium tracking-[0.16em] text-clay-text uppercase">How it works</p>
          <h2
            id="how-it-works-title"
            className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-balance md:text-5xl"
          >
            From the front desk to the follow-up
          </h2>
          <p className="mt-4 max-w-md text-lg text-pretty text-ink-body">
            Four steps, each done by the person who should do it. Scroll to walk through a visit.
          </p>
          <p aria-hidden className="mt-8 hidden items-center gap-3 font-mono text-xs text-ink-muted lg:flex">
            <span className="h-px w-8 bg-line-strong" />
            <span key={current} className="animate-word-in">
              Step {current + 1} of {STEPS.length} · {STEPS[current].title}
            </span>
          </p>
        </div>

        <ol ref={listRef} className="relative space-y-3 lg:max-w-xl">
          {/* The track (dashed) and the drawn line, from the first node centre to the last. */}
          <div
            ref={lineRef}
            aria-hidden
            className="absolute left-5 w-px -translate-x-1/2"
            style={{ top: track.top, height: track.height }}
          >
            <div className="absolute inset-0 border-l border-dashed border-line-strong" />
            <motion.div
              className="absolute inset-x-0 top-0 h-full w-[2px] origin-top -translate-x-[0.5px] rounded-full bg-sage"
              style={{ scaleY: reduced ? 1 : drawn }}
            />
            {reduced ? null : (
              <motion.span
                className="absolute top-0 left-1/2 -mt-1.5 -ml-1.5 size-3 rounded-full bg-sage"
                style={{ y: tipY }}
              />
            )}
          </div>

          {STEPS.map((step, i) => {
            const reached = i <= current;
            const on = reduced || i === current;
            return (
              <li
                key={step.title}
                aria-current={!reduced && i === current ? "step" : undefined}
                className="grid grid-cols-[2.5rem_1fr] gap-4 sm:gap-5"
              >
                <span className="relative mt-3 size-10">
                  <span
                    ref={(el) => {
                      nodeRefs.current[i] = el;
                    }}
                    className={cn(
                      "relative z-10 grid size-10 place-items-center rounded-full border bg-paper font-mono text-xs transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                      reached ? "border-sage text-accent-text" : "border-line-strong text-ink-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute inset-0 rounded-full transition-opacity duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                        reached ? "bg-accent-soft opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="relative">{i + 1}</span>
                  </span>
                  {/* One soft ring each time a step becomes active (keyed so it replays). */}
                  {on && !reduced ? (
                    <span
                      key={`ring-${i}-${current}`}
                      aria-hidden
                      className="absolute inset-0 animate-ring rounded-full border border-sage"
                    />
                  ) : null}
                </span>

                <article
                  className={cn(
                    "relative overflow-hidden rounded-lg border p-4 transition-[background-color,border-color,box-shadow,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                    on
                      ? "translate-x-0 border-line bg-card shadow-card"
                      : "border-line-soft bg-transparent sm:translate-x-2",
                  )}
                >
                  {/* Sage edge that grows down the active card. */}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-y-0 left-0 w-[3px] origin-top bg-sage transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                      on ? "scale-y-100 delay-150" : "scale-y-0",
                    )}
                  />
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                        on ? "bg-accent-soft text-accent-text" : "bg-subtle text-ink-muted",
                      )}
                    >
                      <step.icon aria-hidden className="size-4" />
                    </span>
                    <span className="font-mono text-xs text-ink-muted">
                      Step {i + 1} · {step.who}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-body">{step.body}</p>
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </Section>
  );
}
