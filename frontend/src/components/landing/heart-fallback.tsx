/**
 * Static low-poly heart (SVG): shown while the 3D scene loads, below 768px and with reduced motion.
 * Flat sage facets of different strength on a paper base, separated by paper-coloured seams, plus a
 * few clay specks echoing the 3D particles. Theme colours only, so it switches with light/dark.
 */
import { cn } from "@/lib/utils";

type Point = readonly [number, number];

const P: Record<string, Point> = {
  p0: [200, 132],
  p1: [238, 96],
  p2: [284, 84],
  p3: [330, 112],
  p4: [346, 170],
  p5: [316, 236],
  p6: [258, 296],
  p7: [200, 348],
  p8: [142, 296],
  p9: [84, 236],
  p10: [54, 170],
  p11: [70, 112],
  p12: [116, 84],
  p13: [162, 96],
  a: [128, 152],
  b: [272, 152],
  c: [200, 200],
  dl: [150, 250],
  dr: [250, 250],
};

const OUTLINE = ["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10", "p11", "p12", "p13"];

const FACETS: [string, string, string][] = [
  ["p0", "p13", "a"],
  ["p13", "p12", "a"],
  ["p12", "p11", "a"],
  ["p11", "p10", "a"],
  ["p10", "p9", "a"],
  ["p9", "dl", "a"],
  ["a", "dl", "c"],
  ["a", "c", "p0"],
  ["p9", "p8", "dl"],
  ["p8", "p7", "dl"],
  ["dl", "p7", "c"],
  ["p0", "p1", "b"],
  ["p1", "p2", "b"],
  ["p2", "p3", "b"],
  ["p3", "p4", "b"],
  ["p4", "p5", "b"],
  ["p5", "dr", "b"],
  ["b", "dr", "c"],
  ["b", "c", "p0"],
  ["p5", "p6", "dr"],
  ["p6", "p7", "dr"],
  ["dr", "p7", "c"],
];

const SPECKS: [number, number, number][] = [
  [40, 70, 3],
  [360, 60, 2.5],
  [372, 250, 3.5],
  [28, 290, 2.5],
  [96, 360, 2],
  [318, 352, 3],
  [210, 30, 2],
  [130, 30, 1.5],
  [388, 150, 1.5],
  [12, 180, 2],
];

const points = (keys: readonly string[]) => keys.map((k) => P[k].join(",")).join(" ");

/** Facets further from the top-left light read darker (more sage). */
function tone(keys: readonly string[], index: number): number {
  const cx = keys.reduce((sum, k) => sum + P[k][0], 0) / keys.length;
  const cy = keys.reduce((sum, k) => sum + P[k][1], 0) / keys.length;
  const shade = ((cx - 54) / 292) * 0.5 + ((cy - 84) / 264) * 0.5;
  return Math.round((0.22 + shade * 0.5 + (index % 3) * 0.05) * 100) / 100;
}

export function HeartFallback({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" aria-hidden className={cn("size-full", className)}>
      <g className="origin-center animate-bob">
        <polygon points={points(OUTLINE)} className="fill-paper" />
        {FACETS.map((facet, i) => (
          <polygon
            key={facet.join("-")}
            points={points(facet)}
            fillOpacity={tone(facet, i)}
            strokeWidth={3}
            strokeLinejoin="round"
            className="fill-sage stroke-paper"
          />
        ))}
      </g>
      {SPECKS.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="fill-clay" fillOpacity={0.55} />
      ))}
    </svg>
  );
}
