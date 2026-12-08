"use client";

/**
 * Banner drawings per role, in the admin sprig's own style: fine cream lines, leaves that draw and then
 * fill, two-tone depth with a faint copy behind, ochre accents (`--on-inverse-accent`), a gentle sway, flutter and drifting
 * pollen (the stem-drawing technique of Skiper UI "skiper19", driven by time). Our own illustrations.
 * Who has which: the admin `SageSprig`, doctors `EucalyptusArt`, reception `LavenderArt`, the patient portal
 * `OliveArt` (each chosen from options, see docs/design/README.md); HealingVine, ChamomileArt, TulsiArt and
 * JasmineArt are kept spare.
 * D "Healing vine": a staff with a vine winding up it (the Rod of Asclepius, the sign of medicine,
 *   drawn as a plant), leafing out at every turn.
 * E "Chamomile": three stems open into chamomile flowers (the soothing herb), a bud waiting.
 * F "Eucalyptus": arching branches of round eucalyptus leaves (a medicinal tree), gumnuts at the tips.
 * G "Olive branch": two arching branches of slim olive leaves, ochre olives hanging (welcome, peace).
 * H "Lavender": five stems topped with spikes of buds (the calm of a waiting room), ochre at the tips.
 * I "Tulsi": holy basil, tiers of paired leaves up a stem topped with an ochre flower spike (a home remedy).
 * J "Jasmine": a climbing vine of small leaves with five-petal flowers and ochre buds (a welcome, fragrance).
 * Fixed numbers only, so server and client markup match. Reduced motion: the finished drawing, still.
 */
import { motion } from "motion/react";
import type { ReactNode } from "react";

import {
  at,
  d,
  heading,
  leafPath,
  Pollen,
  r2,
  swing,
  type Cubic,
  type Grain,
  type Point,
} from "./sage-sprig";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

const EASE = [0.65, 0, 0.35, 1] as const;

const stroke = (faint: boolean) => (faint ? "stroke-on-inverse-line" : "stroke-on-inverse/85");

function drawn(still: boolean, delay: number, duration: number, ease: "linear" | typeof EASE = EASE) {
  return still
    ? { initial: false as const, animate: { pathLength: 1 }, transition: { duration: 0 } }
    : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { delay, duration, ease } };
}

/** A leaf-like shape: outline draws, then the fill fades in (the sprig's leaves). */
function FilledShape({
  path,
  still,
  faint,
  delay,
  duration = 0.7,
  width = 1.4,
  fill = "fill-inverse-raised",
}: {
  path: string;
  still: boolean;
  faint: boolean;
  delay: number;
  duration?: number;
  width?: number;
  fill?: string;
}) {
  return (
    <motion.path
      d={path}
      initial={still ? false : { pathLength: 0, fillOpacity: 0 }}
      animate={{ pathLength: 1, fillOpacity: faint ? 0 : 1 }}
      transition={
        still
          ? { duration: 0 }
          : { delay, duration, ease: EASE, fillOpacity: { delay: delay + duration * 0.6, duration: 0.6 } }
      }
      style={{ strokeWidth: width }}
      className={cn("[stroke-linejoin:round]", stroke(faint), faint ? "fill-none" : fill)}
    />
  );
}

/** Each leaf trembles at its own pace once drawn (a CSS loop, see `swing`). */
function Flutter({
  i,
  still,
  amount = 2.5,
  children,
}: {
  i: number;
  still: boolean;
  amount?: number;
  children: ReactNode;
}) {
  return (
    <g {...swing(still, { amount, delay: 2 + (i % 4) * 0.3, duration: 3 + (i % 5) * 0.45 })}>{children}</g>
  );
}

/** The whole plant leans a little from its base, slowly. */
function Sway({ still, children }: { still: boolean; children: ReactNode }) {
  return <g {...swing(still, { amount: 1, delay: 2, duration: 6 })}>{children}</g>;
}

function Bud({ at: point, still, delay, r = 3.6 }: { at: Point; still: boolean; delay: number; r?: number }) {
  return (
    <motion.circle
      cx={r2(point.x)}
      cy={r2(point.y)}
      r={r}
      style={{ originX: 0.5, originY: 0.5 }}
      initial={still ? false : { scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 380, damping: 14 }}
      className="fill-on-inverse-accent"
    />
  );
}

const POLLEN: Grain[] = [
  { x: 140, y: 220, delay: 0, duration: 9 },
  { x: 250, y: 170, delay: 2.5, duration: 11 },
  { x: 205, y: 120, delay: 5, duration: 10 },
  { x: 300, y: 240, delay: 7, duration: 12 },
  { x: 110, y: 270, delay: 3.5, duration: 10 },
];

function Canvas({
  className,
  still,
  plant,
  echo,
}: {
  className?: string;
  still: boolean;
  plant: (faint: boolean) => ReactNode;
  echo: string;
}) {
  return (
    <svg
      viewBox="0 0 360 320"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden
      className={cn("overflow-visible", className)}
    >
      <g transform={echo}>{plant(true)}</g>
      {plant(false)}
      <Pollen grains={POLLEN} still={still} />
    </svg>
  );
}

/** A smooth path through points (Catmull-Rom as cubic Béziers). */
function through(points: Point[]): string {
  let path = `M${r2(points[0].x)} ${r2(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    path += ` C${r2(p1.x + (p2.x - p0.x) / 6)} ${r2(p1.y + (p2.y - p0.y) / 6)} ${r2(p2.x - (p3.x - p1.x) / 6)} ${r2(p2.y - (p3.y - p1.y) / 6)} ${r2(p2.x)} ${r2(p2.y)}`;
  }
  return path;
}

/* ---------- D: Healing vine ---------- */

const STAFF_X = 200;
const TURNS = 3.25;
const VINE_START = 0.45;
const VINE_TIME = 1.7;
const vinePoint = (s: number) => {
  const phase = s * 2 * Math.PI * TURNS;
  return {
    x: STAFF_X + (36 - 18 * s) * Math.sin(phase),
    y: 332 - s * 262,
    front: Math.cos(phase) >= 0,
  };
};

/** The vine split into runs in front of and behind the staff, each with where it starts and ends. */
const VINE_RUNS = (() => {
  const steps = 160;
  const runs: { from: number; to: number; front: boolean; points: Point[] }[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = i / steps;
    const p = vinePoint(s);
    const last = runs[runs.length - 1];
    if (!last || last.front !== p.front) {
      const start = last ? last.points[last.points.length - 1] : null;
      runs.push({ from: last ? last.to : s, to: s, front: p.front, points: start ? [start, p] : [p] });
    } else {
      last.points.push(p);
      last.to = s;
    }
  }
  return runs.map((run) => ({ ...run, path: through(run.points) }));
})();

/** A leaf at every outer turn of the vine, pointing outwards and up, smaller towards the top. */
const VINE_LEAVES = Array.from({ length: 7 }, (_, k) => {
  const s = (0.25 + k / 2) / TURNS;
  const p = vinePoint(s);
  const side = p.x > STAFF_X ? 1 : -1;
  return { s, at: p, angle: side * (56 + k * 3), length: 62 - k * 5 };
});

function Vine(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      <motion.path
        d={`M${STAFF_X} 345 V52`}
        {...drawn(still, 0, 1.1)}
        className={cn("fill-none [stroke-width:2] [stroke-linecap:round]", stroke(faint))}
      />
      <motion.circle
        cx={STAFF_X}
        cy={46}
        r={5}
        initial={still ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        style={{ originX: 0.5, originY: 0.5 }}
        transition={{ delay: 1, type: "spring", stiffness: 300, damping: 15 }}
        className={cn("[stroke-width:1.6]", stroke(faint), faint ? "fill-none" : "fill-inverse-raised")}
      />
      {VINE_RUNS.map((run) => (
        <motion.path
          key={run.from}
          d={run.path}
          {...drawn(still, VINE_START + VINE_TIME * run.from, VINE_TIME * (run.to - run.from), "linear")}
          className={cn(
            "fill-none [stroke-linecap:round]",
            faint ? "stroke-on-inverse-line" : run.front ? "stroke-on-inverse/85" : "stroke-on-inverse/35",
            run.front ? "[stroke-width:1.8]" : "[stroke-width:1.4]",
          )}
        />
      ))}
      {VINE_LEAVES.map((leaf, i) => (
        <g key={i} transform={`translate(${r2(leaf.at.x)} ${r2(leaf.at.y)}) rotate(${leaf.angle})`}>
          <Flutter i={i} still={still}>
            <FilledShape
              path={leafPath(leaf.length)}
              still={still}
              faint={faint}
              delay={VINE_START + VINE_TIME * leaf.s}
            />
            {faint ? null : (
              <motion.path
                d={`M0 -2 L0 ${r2(-leaf.length * 0.86)}`}
                {...drawn(still, VINE_START + VINE_TIME * leaf.s + 0.35, 0.5)}
                className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
              />
            )}
          </Flutter>
        </g>
      ))}
      {faint ? null : (
        <>
          <Bud at={{ x: STAFF_X - 10, y: 62 }} still={still} delay={2.1} />
          <Bud at={{ x: STAFF_X + 9, y: 70 }} still={still} delay={2.22} />
        </>
      )}
    </Sway>
  );
}

export function HealingVine({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Vine(faint, still)}
      echo="translate(-112 52) scale(0.74) rotate(-12 200 340)"
    />
  );
}

/* ---------- E: Chamomile ---------- */

const BASE: Point = { x: 196, y: 345 };
const FLOWER_STEMS: { curve: Cubic; delay: number; size: number }[] = [
  { curve: [BASE, { x: 190, y: 262 }, { x: 150, y: 196 }, { x: 138, y: 138 }], delay: 0.15, size: 1 },
  { curve: [BASE, { x: 202, y: 252 }, { x: 238, y: 150 }, { x: 226, y: 78 }], delay: 0, size: 1.12 },
  { curve: [BASE, { x: 208, y: 282 }, { x: 268, y: 236 }, { x: 300, y: 176 }], delay: 0.3, size: 0.86 },
];
const BUD_STEM: Cubic = [
  at(FLOWER_STEMS[0].curve, 0.5),
  { x: 150, y: 228 },
  { x: 116, y: 220 },
  { x: 98, y: 194 },
];
const FEATHERS: { stem: Cubic; t: number; side: -1 | 1 }[] = [
  { stem: FLOWER_STEMS[0].curve, t: 0.28, side: 1 },
  { stem: FLOWER_STEMS[1].curve, t: 0.22, side: -1 },
  { stem: FLOWER_STEMS[1].curve, t: 0.5, side: 1 },
  { stem: FLOWER_STEMS[2].curve, t: 0.36, side: -1 },
  { stem: FLOWER_STEMS[2].curve, t: 0.62, side: 1 },
];
const PETALS = 13;
/** A chamomile leaf is thin and feathery: a narrow leaf with a few short side strokes. */
const featherPath = (length: number) => {
  const w = length * 0.16;
  return `M0 0 C${r2(w)} ${r2(-length * 0.3)} ${r2(w * 0.8)} ${r2(-length * 0.8)} 0 ${-length} C${r2(-w * 0.8)} ${r2(-length * 0.8)} ${r2(-w)} ${r2(-length * 0.3)} 0 0Z`;
};
const petalPath = (size: number) => {
  const inner = 8 * size;
  const outer = 31 * size;
  const w = 5.2 * size;
  return `M0 ${-inner} C${w} ${-inner - 4} ${w} ${-outer + 5} 0 ${-outer} C${-w} ${-outer + 5} ${-w} ${-inner - 4} 0 ${-inner}Z`;
};

function Flower({
  center,
  size,
  delay,
  still,
  faint,
  i,
}: {
  center: Point;
  size: number;
  delay: number;
  still: boolean;
  faint: boolean;
  i: number;
}) {
  return (
    <g transform={`translate(${r2(center.x)} ${r2(center.y)})`}>
      <g {...swing(still, { amount: 4, delay: 2.2 + i * 0.4, duration: 4 + i * 0.7, center: true })}>
        {Array.from({ length: PETALS }, (_, k) => (
          <g key={k} transform={`rotate(${r2((k * 360) / PETALS + i * 9)})`}>
            <motion.path
              d={petalPath(size)}
              style={{ originX: 0.5, originY: 1 }}
              initial={still ? false : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={still ? { duration: 0 } : { delay: delay + k * 0.035, duration: 0.45, ease: EASE }}
              className={cn(
                "[stroke-width:1.2] [stroke-linejoin:round]",
                stroke(faint),
                faint ? "fill-none" : "fill-inverse-raised",
              )}
            />
          </g>
        ))}
        <motion.circle
          r={7.5 * size}
          initial={still ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          style={{ originX: 0.5, originY: 0.5 }}
          transition={{ delay: delay - 0.1, type: "spring", stiffness: 320, damping: 15 }}
          className={faint ? "fill-none stroke-on-inverse-line [stroke-width:1.2]" : "fill-on-inverse-accent"}
        />
      </g>
    </g>
  );
}

function Chamomile(faint: boolean, still: boolean) {
  const budTip = at(BUD_STEM, 1);
  return (
    <Sway still={still}>
      {FLOWER_STEMS.map((stem) => (
        <motion.path
          key={stem.delay}
          d={d(stem.curve)}
          {...drawn(still, stem.delay, 1.1)}
          className={cn("fill-none [stroke-width:1.6] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      <motion.path
        d={d(BUD_STEM)}
        {...drawn(still, 0.7, 0.7)}
        className={cn("fill-none [stroke-width:1.4] [stroke-linecap:round]", stroke(faint))}
      />
      {FEATHERS.map((leaf, i) => {
        const base = at(leaf.stem, leaf.t);
        return (
          <g
            key={i}
            transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(heading(leaf.stem, leaf.t) + leaf.side * 48)})`}
          >
            <Flutter i={i} still={still} amount={3.5}>
              <FilledShape
                path={featherPath(44 - i * 3)}
                still={still}
                faint={faint}
                delay={0.5 + i * 0.12}
                width={1.2}
              />
            </Flutter>
          </g>
        );
      })}
      {/* The bud: closed petals in a cup of green. */}
      <g transform={`translate(${r2(budTip.x)} ${r2(budTip.y)}) rotate(${r2(heading(BUD_STEM, 1))})`}>
        <Flutter i={7} still={still} amount={5}>
          <FilledShape
            path="M0 0 C7 -3 7 -16 0 -21 C-7 -16 -7 -3 0 0Z"
            still={still}
            faint={faint}
            delay={1.3}
            duration={0.5}
          />
          <motion.path
            d="M-5 -4 L0 -12 L5 -4"
            {...drawn(still, 1.6, 0.3)}
            className={cn(
              "fill-none [stroke-width:1.1] [stroke-linejoin:round]",
              faint ? "stroke-on-inverse-line" : "stroke-on-inverse-body/60",
            )}
          />
        </Flutter>
      </g>
      {FLOWER_STEMS.map((stem, i) => (
        <Flower
          key={i}
          i={i}
          center={at(stem.curve, 1)}
          size={stem.size}
          delay={1.15 + stem.delay}
          still={still}
          faint={faint}
        />
      ))}
    </Sway>
  );
}

export function ChamomileArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Chamomile(faint, still)}
      echo="translate(-104 50) scale(0.76) rotate(-10 196 345)"
    />
  );
}

/* ---------- F: Eucalyptus ---------- */

const E_BASE: Point = { x: 214, y: 345 };
const BRANCHES: { curve: Cubic; delay: number }[] = [
  { curve: [E_BASE, { x: 206, y: 250 }, { x: 182, y: 150 }, { x: 116, y: 104 }], delay: 0 },
  { curve: [E_BASE, { x: 222, y: 244 }, { x: 266, y: 168 }, { x: 322, y: 140 }], delay: 0.2 },
];
const TWIG: Cubic = [at(BRANCHES[0].curve, 0.42), { x: 176, y: 226 }, { x: 140, y: 236 }, { x: 108, y: 224 }];
/** A round eucalyptus leaf on a short stalk, hanging from (0,0). */
const coinPath = (r: number) =>
  `M0 0 L0 -4 C${r2(r * 0.95)} -6 ${r2(r * 1.05)} ${r2(-r * 2 - 2)} 0 ${r2(-r * 2 - 4)} C${r2(-r * 1.05)} ${r2(-r * 2 - 2)} ${r2(-r * 0.95)} -6 0 -4Z`;
const COINS = [
  ...[0.3, 0.52, 0.74, 0.93].flatMap((t, k) =>
    ([-1, 1] as const).map((side) => ({ stem: BRANCHES[0].curve, t, side, r: 19 - k * 2.2, delay: 0.5 + t })),
  ),
  ...[0.34, 0.6, 0.86].flatMap((t, k) =>
    ([-1, 1] as const).map((side) => ({ stem: BRANCHES[1].curve, t, side, r: 18 - k * 2.4, delay: 0.7 + t })),
  ),
  ...[0.5, 0.85].map((t, k) => ({
    stem: TWIG,
    t,
    side: (k ? 1 : -1) as -1 | 1,
    r: 13 - k * 2,
    delay: 1.1 + t * 0.4,
  })),
];

function Eucalyptus(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      {[...BRANCHES, { curve: TWIG, delay: 0.6 }].map((branch) => (
        <motion.path
          key={branch.delay}
          d={d(branch.curve)}
          {...drawn(still, branch.delay, 1.1)}
          className={cn("fill-none [stroke-width:1.6] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      {COINS.map((leaf, i) => {
        const base = at(leaf.stem, leaf.t);
        // Leaves hang out and downwards from the branch.
        const angle = heading(leaf.stem, leaf.t) + leaf.side * 118;
        return (
          <g key={i} transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(angle)})`}>
            <Flutter i={i} still={still} amount={4}>
              <FilledShape
                path={coinPath(leaf.r)}
                still={still}
                faint={faint}
                delay={leaf.delay}
                duration={0.6}
              />
              {faint ? null : (
                <motion.path
                  d={`M0 -5 L0 ${r2(-leaf.r * 1.9)}`}
                  {...drawn(still, leaf.delay + 0.3, 0.4)}
                  className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
                />
              )}
            </Flutter>
          </g>
        );
      })}
      {faint
        ? null
        : BRANCHES.map((branch, b) => {
            const tip = at(branch.curve, 1);
            return [-1, 0, 1].map((k) => (
              <Bud
                key={`${b}${k}`}
                at={{ x: tip.x + k * 6 * (b ? 1 : -1), y: tip.y + Math.abs(k) * 5 - 3 }}
                r={3.2}
                still={still}
                delay={1.9 + b * 0.15 + (k + 1) * 0.07}
              />
            ));
          })}
    </Sway>
  );
}

export function EucalyptusArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Eucalyptus(faint, still)}
      echo="translate(-108 48) scale(0.76) rotate(-14 214 345)"
    />
  );
}

/** A narrow, pointed leaf (olive, lavender) pointing up from (0,0). */
const slimPath = (length: number, slim = 0.17) => {
  const w = length * slim;
  return `M0 0 C${r2(w)} ${r2(-length * 0.3)} ${r2(w * 0.85)} ${r2(-length * 0.78)} 0 ${-length} C${r2(-w * 0.85)} ${r2(-length * 0.78)} ${r2(-w)} ${r2(-length * 0.3)} 0 0Z`;
};

/* ---------- G: Olive branch ---------- */

const O_BASE: Point = { x: 222, y: 345 };
const OLIVE_BRANCHES: { curve: Cubic; delay: number; ts: number[]; length: number }[] = [
  {
    curve: [O_BASE, { x: 214, y: 262 }, { x: 190, y: 178 }, { x: 112, y: 118 }],
    delay: 0,
    ts: [0.2, 0.34, 0.48, 0.62, 0.76, 0.9],
    length: 54,
  },
  {
    curve: [O_BASE, { x: 236, y: 262 }, { x: 268, y: 196 }, { x: 318, y: 150 }],
    delay: 0.25,
    ts: [0.3, 0.5, 0.7, 0.88],
    length: 46,
  },
];
/** Olives hang from short stalks: where on which branch, and which way they lean. */
const OLIVES = [
  { branch: 0, t: 0.42, lean: -1 },
  { branch: 0, t: 0.7, lean: 1 },
  { branch: 1, t: 0.6, lean: -1 },
] as const;

function Olive(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      {OLIVE_BRANCHES.map((branch) => (
        <motion.path
          key={branch.delay}
          d={d(branch.curve)}
          {...drawn(still, branch.delay, 1.1)}
          className={cn("fill-none [stroke-width:1.7] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      {OLIVE_BRANCHES.flatMap((branch, b) => [
        ...branch.ts.flatMap((t, k) =>
          ([-1, 1] as const).map((side) => ({
            b,
            t,
            side,
            length: branch.length - k * 3,
            delay: branch.delay + 0.35 + t * 1.1,
            k,
          })),
        ),
        { b, t: 1, side: 0 as const, length: branch.length - 14, delay: branch.delay + 1.3, k: 9 },
      ]).map((leaf, i) => {
        const curve = OLIVE_BRANCHES[leaf.b].curve;
        const base = at(curve, leaf.t);
        return (
          <g
            key={i}
            transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(heading(curve, leaf.t) + leaf.side * 44)})`}
          >
            <Flutter i={i} still={still} amount={3}>
              <FilledShape
                path={slimPath(leaf.length)}
                still={still}
                faint={faint}
                delay={leaf.delay}
                width={1.3}
              />
              {faint ? null : (
                <motion.path
                  d={`M0 -2 L0 ${r2(-leaf.length * 0.84)}`}
                  {...drawn(still, leaf.delay + 0.3, 0.45)}
                  className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
                />
              )}
            </Flutter>
          </g>
        );
      })}
      {faint
        ? null
        : OLIVES.map((olive, i) => {
            const from = at(OLIVE_BRANCHES[olive.branch].curve, olive.t);
            const to = { x: from.x + olive.lean * 9, y: from.y + 22 };
            const delay = 1.5 + i * 0.2;
            return (
              <g key={i}>
                <motion.path
                  d={`M${r2(from.x)} ${r2(from.y)} Q${r2(from.x + olive.lean * 9)} ${r2(from.y + 8)} ${r2(to.x)} ${r2(to.y)}`}
                  {...drawn(still, delay, 0.4)}
                  className="fill-none stroke-on-inverse/85 [stroke-width:1.2] [stroke-linecap:round]"
                />
                <motion.ellipse
                  cx={r2(to.x)}
                  cy={r2(to.y + 9)}
                  rx={6.5}
                  ry={9.5}
                  transform={`rotate(${olive.lean * -12} ${r2(to.x)} ${r2(to.y)})`}
                  style={{ originX: 0.5, originY: 0, transformBox: "fill-box" }}
                  initial={still ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: delay + 0.35, type: "spring", stiffness: 320, damping: 13 }}
                  className="fill-on-inverse-accent"
                />
              </g>
            );
          })}
    </Sway>
  );
}

export function OliveArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Olive(faint, still)}
      echo="translate(-100 46) scale(0.76) rotate(-12 222 345)"
    />
  );
}

/* ---------- H: Lavender ---------- */

const L_BASE: Point = { x: 200, y: 345 };
const LAVENDER: Cubic[] = [
  [L_BASE, { x: 192, y: 262 }, { x: 150, y: 190 }, { x: 124, y: 96 }],
  [L_BASE, { x: 198, y: 250 }, { x: 180, y: 150 }, { x: 170, y: 54 }],
  [L_BASE, { x: 204, y: 248 }, { x: 214, y: 140 }, { x: 222, y: 34 }],
  [L_BASE, { x: 212, y: 256 }, { x: 252, y: 170 }, { x: 268, y: 72 }],
  [L_BASE, { x: 214, y: 282 }, { x: 282, y: 232 }, { x: 316, y: 146 }],
];
const WHORLS = 8;
const BASAL = [
  { angle: -60, length: 72, delay: 0.3 },
  { angle: 54, length: 66, delay: 0.4 },
  { angle: -26, length: 78, delay: 0.5 },
  { angle: 24, length: 70, delay: 0.55 },
];

function Lavender(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      {LAVENDER.map((stem, i) => (
        <motion.path
          key={i}
          d={d(stem)}
          {...drawn(still, i * 0.1, 1.1)}
          className={cn("fill-none [stroke-width:1.5] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      <g transform={`translate(${L_BASE.x} ${L_BASE.y - 14})`}>
        {BASAL.map((leaf, i) => (
          <g key={i} transform={`rotate(${leaf.angle})`}>
            <Flutter i={i} still={still} amount={2}>
              <FilledShape
                path={slimPath(leaf.length, 0.13)}
                still={still}
                faint={faint}
                delay={leaf.delay}
                width={1.3}
              />
            </Flutter>
          </g>
        ))}
      </g>
      {LAVENDER.map((stem, i) => (
        // One group per spike: it sways from where the buds start.
        <Flutter key={i} i={i} still={still} amount={2.2}>
          {Array.from({ length: WHORLS + 1 }, (_, k) => {
            const t = k === WHORLS ? 1 : 0.58 + k * 0.052;
            const base = at(stem, t);
            const angle = heading(stem, t);
            const size = 16 - k * 0.9;
            const top = k >= WHORLS - 2;
            const delay = 0.6 + i * 0.12 + t * 1.1;
            const bud = (rotate: number) => (
              <g
                key={rotate}
                transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(angle + rotate)})`}
              >
                <FilledShape
                  path={leafPath(size)}
                  still={still}
                  faint={faint}
                  delay={delay}
                  duration={0.5}
                  width={1.1}
                  fill={top ? "fill-on-inverse-accent" : "fill-inverse-raised"}
                />
              </g>
            );
            return k === WHORLS ? bud(0) : [bud(-34), bud(34)];
          })}
        </Flutter>
      ))}
    </Sway>
  );
}

export function LavenderArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Lavender(faint, still)}
      echo="translate(-106 50) scale(0.76) rotate(-11 200 345)"
    />
  );
}

/* ---------- I: Tulsi (holy basil) ---------- */

/** A broad leaf with a soft point (tulsi, jasmine), pointing up from (0,0). */
const ovatePath = (length: number, wide = 0.5) => {
  const w = length * wide;
  return `M0 0 C${r2(w)} ${r2(-length * 0.12)} ${r2(w * 0.9)} ${r2(-length * 0.7)} 0 ${-length} C${r2(-w * 0.9)} ${r2(-length * 0.7)} ${r2(-w)} ${r2(-length * 0.12)} 0 0Z`;
};

const T_BASE: Point = { x: 202, y: 345 };
const TULSI_MAIN: Cubic = [T_BASE, { x: 198, y: 268 }, { x: 206, y: 160 }, { x: 201, y: 58 }];
const TULSI_SIDES: { curve: Cubic; delay: number }[] = [
  { curve: [at(TULSI_MAIN, 0.3), { x: 232, y: 244 }, { x: 270, y: 200 }, { x: 292, y: 142 }], delay: 0.55 },
  { curve: [at(TULSI_MAIN, 0.44), { x: 170, y: 214 }, { x: 134, y: 196 }, { x: 108, y: 150 }], delay: 0.7 },
];
/** Tiers of paired leaves up the stem, smaller towards the top. */
const TULSI_TIERS = [0.14, 0.27, 0.4, 0.53, 0.66].map((t, k) => ({
  t,
  length: 66 - k * 6,
  delay: 0.3 + t * 1.2,
}));
const SIDE_LEAVES = TULSI_SIDES.flatMap((side, b) =>
  [0.4, 0.68].flatMap((t, k) =>
    ([-1, 1] as const).map((s) => ({
      b,
      t,
      s,
      length: 40 - k * 6 - b * 2,
      delay: side.delay + 0.3 + t * 0.8,
    })),
  ),
);
/** Tulsi's flower spike: whorls of tiny flowers up the stem tip. */
const spike = (stem: Cubic, from: number, count: number, size: number, delay: number) =>
  Array.from({ length: count + 1 }, (_, k) => ({
    stem,
    t: k === count ? 1 : from + (k * (1 - from)) / count,
    size: size - k * (size * 0.07),
    delay: delay + (k / count) * 0.9,
    tip: k === count,
  }));
const TULSI_SPIKES = [
  ...spike(TULSI_MAIN, 0.8, 5, 12, 1.5),
  ...spike(TULSI_SIDES[0].curve, 0.74, 3, 9, 1.8),
  ...spike(TULSI_SIDES[1].curve, 0.74, 3, 9, 1.95),
];

function Tulsi(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      {[{ curve: TULSI_MAIN, delay: 0 }, ...TULSI_SIDES].map((stem) => (
        <motion.path
          key={stem.delay}
          d={d(stem.curve)}
          {...drawn(still, stem.delay, 1.1)}
          className={cn("fill-none [stroke-width:1.7] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      {TULSI_TIERS.flatMap((tier, k) =>
        ([-1, 1] as const).map((side) => (
          <g
            key={`${k}${side}`}
            transform={`translate(${r2(at(TULSI_MAIN, tier.t).x)} ${r2(at(TULSI_MAIN, tier.t).y)}) rotate(${r2(heading(TULSI_MAIN, tier.t) + side * 62)})`}
          >
            <Flutter i={k * 2 + (side > 0 ? 1 : 0)} still={still} amount={2.5}>
              <FilledShape path={ovatePath(tier.length)} still={still} faint={faint} delay={tier.delay} />
              {faint ? null : (
                <motion.path
                  d={`M0 -2 L0 ${r2(-tier.length * 0.86)}`}
                  {...drawn(still, tier.delay + 0.3, 0.45)}
                  className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
                />
              )}
            </Flutter>
          </g>
        )),
      )}
      {SIDE_LEAVES.map((leaf, i) => {
        const curve = TULSI_SIDES[leaf.b].curve;
        const base = at(curve, leaf.t);
        return (
          <g
            key={i}
            transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(heading(curve, leaf.t) + leaf.s * 58)})`}
          >
            <Flutter i={i + 3} still={still} amount={3}>
              <FilledShape
                path={ovatePath(leaf.length)}
                still={still}
                faint={faint}
                delay={leaf.delay}
                width={1.3}
              />
            </Flutter>
          </g>
        );
      })}
      {TULSI_SPIKES.map((bud, i) => {
        const base = at(bud.stem, bud.t);
        const angle = heading(bud.stem, bud.t);
        const shape = (rotate: number) => (
          <g key={rotate} transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(angle + rotate)})`}>
            <FilledShape
              path={ovatePath(bud.size, 0.42)}
              still={still}
              faint={faint}
              delay={bud.delay}
              duration={0.45}
              width={1.1}
              fill="fill-on-inverse-accent"
            />
          </g>
        );
        return <g key={i}>{bud.tip ? shape(0) : [shape(-46), shape(46)]}</g>;
      })}
    </Sway>
  );
}

export function TulsiArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Tulsi(faint, still)}
      echo="translate(-104 50) scale(0.76) rotate(-12 202 345)"
    />
  );
}

/* ---------- J: Jasmine ---------- */

const J_MAIN: Cubic = [
  { x: 152, y: 345 },
  { x: 128, y: 252 },
  { x: 246, y: 214 },
  { x: 214, y: 64 },
];
const J_STEMS: { curve: Cubic; delay: number }[] = [
  { curve: J_MAIN, delay: 0 },
  { curve: [at(J_MAIN, 0.48), { x: 250, y: 176 }, { x: 290, y: 190 }, { x: 318, y: 130 }], delay: 0.6 },
  { curve: [at(J_MAIN, 0.3), { x: 118, y: 222 }, { x: 92, y: 208 }, { x: 86, y: 150 }], delay: 0.5 },
];
const J_LEAVES = J_STEMS.flatMap((stem, b) =>
  (b === 0 ? [0.14, 0.3, 0.46, 0.62, 0.78] : [0.34, 0.62]).flatMap((t, k) =>
    ([-1, 1] as const).map((s) => ({
      b,
      t,
      s,
      length: (b === 0 ? 36 : 30) - k * 3,
      delay: stem.delay + 0.3 + t * 1.1,
    })),
  ),
);
/** Flowers: where, how big, and when they open. */
const J_FLOWERS = [
  { at: at(J_MAIN, 1), size: 1.05, delay: 1.7 },
  { at: at(J_STEMS[1].curve, 1), size: 0.95, delay: 2.0 },
  { at: at(J_STEMS[2].curve, 1), size: 0.9, delay: 2.15 },
  { at: at(J_MAIN, 0.7), size: 0.8, delay: 1.9 },
  { at: at(J_STEMS[1].curve, 0.6), size: 0.7, delay: 2.1 },
];
const J_BUDS = [at(J_MAIN, 0.86), at(J_STEMS[1].curve, 0.84), at(J_MAIN, 0.56)];
const jasminePetal = (size: number) => {
  const length = 21 * size;
  const w = 6.4 * size;
  return `M0 -2 C${r2(w)} ${r2(-length * 0.3)} ${r2(w * 0.85)} ${r2(-length * 0.8)} 0 ${r2(-length)} C${r2(-w * 0.85)} ${r2(-length * 0.8)} ${r2(-w)} ${r2(-length * 0.3)} 0 -2Z`;
};

function Jasmine(faint: boolean, still: boolean) {
  return (
    <Sway still={still}>
      {J_STEMS.map((stem) => (
        <motion.path
          key={stem.delay}
          d={d(stem.curve)}
          {...drawn(still, stem.delay, 1.2)}
          className={cn("fill-none [stroke-width:1.6] [stroke-linecap:round]", stroke(faint))}
        />
      ))}
      {J_LEAVES.map((leaf, i) => {
        const curve = J_STEMS[leaf.b].curve;
        const base = at(curve, leaf.t);
        return (
          <g
            key={i}
            transform={`translate(${r2(base.x)} ${r2(base.y)}) rotate(${r2(heading(curve, leaf.t) + leaf.s * 54)})`}
          >
            <Flutter i={i} still={still} amount={3.5}>
              <FilledShape
                path={ovatePath(leaf.length, 0.36)}
                still={still}
                faint={faint}
                delay={leaf.delay}
                width={1.3}
              />
              {faint ? null : (
                <motion.path
                  d={`M0 -2 L0 ${r2(-leaf.length * 0.84)}`}
                  {...drawn(still, leaf.delay + 0.3, 0.4)}
                  className="fill-none stroke-on-inverse-body/50 [stroke-width:1] [stroke-linecap:round]"
                />
              )}
            </Flutter>
          </g>
        );
      })}
      {faint
        ? null
        : J_BUDS.map((bud, i) => (
            <motion.ellipse
              key={i}
              cx={r2(bud.x + 6)}
              cy={r2(bud.y - 4)}
              rx={3}
              ry={6}
              transform={`rotate(24 ${r2(bud.x + 6)} ${r2(bud.y - 4)})`}
              style={{ originX: 0.5, originY: 1, transformBox: "fill-box" }}
              initial={still ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 1.6 + i * 0.15, type: "spring", stiffness: 320, damping: 14 }}
              className="fill-on-inverse-accent"
            />
          ))}
      {J_FLOWERS.map((flower, i) => (
        <g key={i} transform={`translate(${r2(flower.at.x)} ${r2(flower.at.y)})`}>
          <g {...swing(still, { amount: 5, delay: 2.4 + i * 0.3, duration: 4 + i * 0.6, center: true })}>
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k} transform={`rotate(${r2(k * 72 + i * 14)})`}>
                <motion.path
                  d={jasminePetal(flower.size)}
                  style={{ originX: 0.5, originY: 1, transformBox: "fill-box" }}
                  initial={still ? false : { scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={
                    still ? { duration: 0 } : { delay: flower.delay + k * 0.06, duration: 0.5, ease: EASE }
                  }
                  className={cn(
                    "[stroke-width:1.2] [stroke-linejoin:round]",
                    stroke(faint),
                    faint ? "fill-none" : "fill-inverse-raised",
                  )}
                />
              </g>
            ))}
            <motion.circle
              r={2.8 * flower.size}
              initial={still ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              style={{ originX: 0.5, originY: 0.5, transformBox: "fill-box" }}
              transition={{ delay: flower.delay - 0.1, type: "spring", stiffness: 320, damping: 15 }}
              className={
                faint ? "fill-none stroke-on-inverse-line [stroke-width:1.1]" : "fill-on-inverse-accent"
              }
            />
          </g>
        </g>
      ))}
    </Sway>
  );
}

export function JasmineArt({ className }: { className?: string }) {
  const still = usePrefersReducedMotion();
  return (
    <Canvas
      className={className}
      still={still}
      plant={(faint) => Jasmine(faint, still)}
      echo="translate(-100 50) scale(0.76) rotate(-12 152 345)"
    />
  );
}
