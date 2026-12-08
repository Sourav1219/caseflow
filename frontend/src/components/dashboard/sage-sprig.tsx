"use client";

/**
 * SageSprig: the banner's illustration, a sprig of sage in fine cream lines (the theme is "Sage and
 * paper"). On first paint the stem draws itself upwards, the leaves unfold from base to tip and fill
 * in, and two ochre buds open at the top (~2 s, once). Then it idles: the sprig sways a little, each
 * leaf flutters at its own pace and a few grains of pollen drift up.
 * Our own illustration; the self-drawing path is the technique of Skiper UI "skiper19 Svg follow
 * scroll" (https://skiper-ui.com, free tier, credited in the public footer), driven by time here
 * instead of scroll. Geometry is computed from fixed numbers, so server and client markup match.
 * Reduced motion: the finished drawing, still.
 */
import { motion } from "motion/react";
import type { CSSProperties } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type Point = { x: number; y: number };
export type Cubic = [Point, Point, Point, Point];

export const at = ([p0, p1, p2, p3]: Cubic, t: number): Point => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};

/** Direction of the curve at t, in degrees (0 = pointing up, clockwise positive). */
export const heading = ([p0, p1, p2, p3]: Cubic, t: number): number => {
  const u = 1 - t;
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
};

export const d = (c: Cubic) =>
  `M${c[0].x} ${c[0].y} C${c[1].x} ${c[1].y} ${c[2].x} ${c[2].y} ${c[3].x} ${c[3].y}`;
export const r2 = (n: number) => Math.round(n * 100) / 100;

/** A sage leaf pointing up from (0,0): long oval with a soft point, plus its midrib. */
export const leafPath = (length: number) => {
  const w = length * 0.4;
  return `M0 0 C${r2(w * 0.62)} ${r2(-length * 0.2)} ${r2(w * 0.56)} ${r2(-length * 0.78)} 0 ${-length} C${r2(-w * 0.56)} ${r2(-length * 0.78)} ${r2(-w * 0.62)} ${r2(-length * 0.2)} 0 0Z`;
};

interface Leaf {
  stem: Cubic;
  t: number;
  side: -1 | 0 | 1;
  length: number;
  /** Seconds after start when this leaf begins to draw. */
  delay: number;
}

const MAIN: Cubic = [
  { x: 205, y: 340 },
  { x: 188, y: 260 },
  { x: 232, y: 165 },
  { x: 214, y: 46 },
];
const RIGHT_FROM = at(MAIN, 0.4);
const RIGHT: Cubic = [RIGHT_FROM, { x: 250, y: 175 }, { x: 285, y: 160 }, { x: 318, y: 112 }];
const LEFT_FROM = at(MAIN, 0.24);
const LEFT: Cubic = [LEFT_FROM, { x: 160, y: 225 }, { x: 125, y: 215 }, { x: 96, y: 176 }];

const STEMS: { curve: Cubic; delay: number; duration: number }[] = [
  { curve: MAIN, delay: 0, duration: 1.1 },
  { curve: RIGHT, delay: 0.55, duration: 0.8 },
  { curve: LEFT, delay: 0.4, duration: 0.8 },
];

const LEAVES: Leaf[] = [
  { stem: MAIN, t: 0.16, side: -1, length: 66, delay: 0.25 },
  { stem: MAIN, t: 0.3, side: 1, length: 62, delay: 0.4 },
  { stem: MAIN, t: 0.5, side: -1, length: 56, delay: 0.6 },
  { stem: MAIN, t: 0.64, side: 1, length: 48, delay: 0.75 },
  { stem: MAIN, t: 0.78, side: -1, length: 40, delay: 0.9 },
  { stem: MAIN, t: 0.9, side: 1, length: 32, delay: 1.0 },
  { stem: MAIN, t: 1, side: 0, length: 26, delay: 1.1 },
  { stem: RIGHT, t: 0.45, side: -1, length: 44, delay: 0.85 },
  { stem: RIGHT, t: 0.72, side: 1, length: 38, delay: 1.0 },
  { stem: RIGHT, t: 1, side: 0, length: 34, delay: 1.2 },
  { stem: LEFT, t: 0.5, side: 1, length: 40, delay: 0.7 },
  { stem: LEFT, t: 1, side: 0, length: 34, delay: 1.0 },
];

const TIP = at(MAIN, 1);
const BUDS: Point[] = [
  { x: r2(TIP.x - 9), y: r2(TIP.y + 4) },
  { x: r2(TIP.x + 8), y: r2(TIP.y + 10) },
];

/**
 * The endless idle movement, as a CSS loop (`.cf-swing` in globals.css): a rotation between -amount
 * and +amount degrees, back and forth, pivoting on the element's base (or its centre). Motion JS loops
 * did this before and cost a style recalc and a layout every frame. Props for a <g>; none when still.
 */
export function swing(
  still: boolean,
  {
    amount,
    delay,
    duration,
    center = false,
  }: { amount: number; delay: number; duration: number; center?: boolean },
): { className?: string; style?: CSSProperties } {
  if (still) return {};
  return {
    className: cn("cf-swing", center && "cf-swing-center"),
    style: {
      "--swing": `${amount}deg`,
      animationDelay: `${delay}s`,
      animationDuration: `${duration}s`,
    } as CSSProperties,
  };
}

export type Grain = { x: number; y: number; delay: number; duration: number };

/** A few grains of pollen drifting up (`.cf-pollen` CSS loop); nothing when still. */
export function Pollen({ grains, still }: { grains: Grain[]; still: boolean }) {
  if (still) return null;
  return grains.map((grain, i) => (
    <circle
      key={i}
      cx={grain.x}
      cy={grain.y}
      r={1.6}
      className="cf-pollen fill-on-inverse-body"
      style={{ animationDelay: `${2 + grain.delay}s`, animationDuration: `${grain.duration}s` }}
    />
  ));
}

const POLLEN: Grain[] = [
  { x: 150, y: 210, delay: 0, duration: 9 },
  { x: 250, y: 180, delay: 2.5, duration: 11 },
  { x: 205, y: 120, delay: 5, duration: 10 },
  { x: 290, y: 240, delay: 7, duration: 12 },
  { x: 120, y: 260, delay: 3.5, duration: 10 },
];

const DRAW_EASE = [0.65, 0, 0.35, 1] as const;

function Sprig({ faint = false, still }: { faint?: boolean; still: boolean }) {
  const line = faint ? "stroke-on-inverse-line" : "stroke-on-inverse/85";
  const draw = (delay: number, duration: number) =>
    still
      ? // Set the finished state explicitly: the first (pre-hydration) render may already have
        // started the draw, so "no animation" alone would leave the lines undrawn.
        { initial: false as const, animate: { pathLength: 1 }, transition: { duration: 0 } }
      : {
          initial: { pathLength: 0 },
          animate: { pathLength: 1 },
          transition: { delay, duration, ease: DRAW_EASE },
        };

  return (
    <g {...swing(still, { amount: 1.2, delay: 2, duration: 5.5 })}>
      {STEMS.map((stem) => (
        <motion.path
          key={d(stem.curve)}
          d={d(stem.curve)}
          {...draw(stem.delay, stem.duration)}
          className={cn("fill-none [stroke-width:1.6] [stroke-linecap:round]", line)}
        />
      ))}

      {LEAVES.map((leaf, i) => {
        const base = at(leaf.stem, leaf.t);
        const angle = heading(leaf.stem, leaf.t) + leaf.side * 52;
        return (
          <g key={i} transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(angle)})`}>
            <g {...swing(still, { amount: 2.5, delay: 2 + (i % 4) * 0.3, duration: 3 + (i % 5) * 0.45 })}>
              <motion.path
                d={leafPath(leaf.length)}
                {...draw(leaf.delay, 0.7)}
                className={cn(
                  "[stroke-width:1.4] [stroke-linejoin:round]",
                  line,
                  faint ? "fill-none" : "fill-inverse-raised",
                )}
                style={{ fillOpacity: still || faint ? undefined : 0 }}
                {...(still || faint
                  ? {}
                  : {
                      animate: { pathLength: 1, fillOpacity: 1 },
                      transition: {
                        delay: leaf.delay,
                        duration: 0.7,
                        ease: DRAW_EASE,
                        fillOpacity: { delay: leaf.delay + 0.45, duration: 0.6 },
                      },
                    })}
              />
              {faint ? null : (
                <motion.path
                  d={`M0 -2 L0 ${r2(-leaf.length * 0.86)}`}
                  {...draw(leaf.delay + 0.35, 0.5)}
                  className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
                />
              )}
            </g>
          </g>
        );
      })}

      {faint
        ? null
        : BUDS.map((bud, i) => (
            <motion.circle
              key={i}
              cx={bud.x}
              cy={bud.y}
              r={3.6}
              style={{ originX: 0.5, originY: 0.5 }}
              initial={still ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 1.6 + i * 0.12, type: "spring", stiffness: 380, damping: 14 }}
              className="fill-on-inverse-accent"
            />
          ))}
    </g>
  );
}

export function SageSprig({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();

  return (
    <svg
      viewBox="0 0 360 320"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden
      className={cn("overflow-visible", className)}
    >
      {/* A fainter sprig behind, for depth */}
      <g transform="translate(-70 40) scale(0.78) rotate(-14 205 340)">
        <Sprig faint still={still} />
      </g>
      <Sprig still={still} />

      <Pollen grains={POLLEN} still={still} />
    </svg>
  );
}
