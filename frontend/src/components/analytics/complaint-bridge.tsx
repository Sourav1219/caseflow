"use client";

/**
 * ComplaintBridge: why people came and what they were found to have, as one picture. Chief complaints
 * on the left, diagnoses on the right, and a band for each pair recorded on the same visit, as thick
 * as the number of visits. The strongest six on each side are named; the rest are gathered into
 * "Other". Pointing at (or tapping) a complaint, a diagnosis or a band traces it in clay and the
 * caption reads it out, with the change on the previous period from the top lists. Replaces the two
 * ranked cards (TopRegister). Drawn in real pixels from the container's width, so labels stay
 * legible on a phone. Bands wipe in once from the left (off for reduced motion). Screen readers get
 * a table. Design record: docs/design/README.md ("Complaints and diagnoses").
 */
import { motion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import type { ComplaintLink, TopRow } from "./view";

const NODE = 8;
const GAP = 10;
const ROW = 36;
const OTHER = "\u0000other";

interface Side {
  keys: string[];
  totals: Map<string, number>;
}

function side(links: ComplaintLink[], pick: (link: ComplaintLink) => string | null): Side {
  const totals = new Map<string, number>();
  for (const link of links) {
    const key = pick(link) ?? OTHER;
    totals.set(key, (totals.get(key) ?? 0) + link.count);
  }
  const keys = [...totals.keys()]
    .filter((key) => key !== OTHER)
    .sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0) || a.localeCompare(b));
  if (totals.has(OTHER)) keys.push(OTHER);
  return { keys, totals };
}

function stack(s: Side, scale: number, height: number) {
  const used =
    s.keys.reduce((acc, key) => acc + (s.totals.get(key) ?? 0) * scale, 0) + GAP * (s.keys.length - 1);
  let y = (height - used) / 2;
  const boxes = new Map<string, { y: number; h: number }>();
  for (const key of s.keys) {
    const h = Math.max(2, (s.totals.get(key) ?? 0) * scale);
    boxes.set(key, { y, h });
    y += h + GAP;
  }
  return boxes;
}

/** How a label moved against the previous period's top list, in words. */
function movement(label: string, rows: TopRow[], previous: TopRow[]): string | null {
  const now = rows.find((row) => row.label.toLowerCase() === label.toLowerCase());
  if (!now) return null;
  const before = previous.find((row) => row.label.toLowerCase() === label.toLowerCase())?.count;
  const visits = `${now.count} visit${now.count === 1 ? "" : "s"}`;
  if (before === undefined) return `${visits}, new this period`;
  const change = now.count - before;
  if (change === 0) return `${visits}, same as the last period`;
  return `${visits}, ${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than the last period`;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** "a 3, b 2 and c 1". */
function listed(items: [string, number][]): string {
  const parts = items.map(([name, n]) => `${name} ${n}`);
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
    : (parts[0] ?? "");
}

type Focus = { side: "complaint" | "diagnosis"; key: string } | null;

export function ComplaintBridge({
  links,
  complaints,
  diagnoses,
  previousComplaints,
  previousDiagnoses,
}: {
  links: ComplaintLink[];
  complaints: TopRow[];
  diagnoses: TopRow[];
  previousComplaints: TopRow[];
  previousDiagnoses: TopRow[];
}) {
  const reduced = usePrefersReducedMotion();
  const clipId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [focus, setFocus] = useState<Focus>(null);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  if (!links.length)
    return (
      <p className="py-10 text-center text-sm text-ink-muted">
        No completed visit in this period has both a chief complaint and a diagnosis.
      </p>
    );

  const left = side(links, (link) => link.complaint);
  const right = side(links, (link) => link.diagnosis);
  const total = links.reduce((acc, link) => acc + link.count, 0);
  const height = Math.max(220, Math.max(left.keys.length, right.keys.length) * ROW);
  const scale = (height - 16 - GAP * (Math.max(left.keys.length, right.keys.length) - 1)) / total;
  const leftBoxes = stack(left, scale, height);
  const rightBoxes = stack(right, scale, height);

  // Label columns: about 30% of the width each side (38% on a phone, where names matter more than
  // band length); the bands run between them.
  const narrow = width < 520;
  const labelWidth = narrow ? width * 0.38 : Math.min(230, Math.max(92, width * 0.3));
  const x0 = labelWidth;
  const x1 = width - labelWidth - NODE;
  const chars = Math.max(8, Math.floor((labelWidth - 30) / 6.8));
  const fit = (text: string) => (text.length > chars ? `${text.slice(0, chars - 1)}…` : text);
  const name = (key: string, which: "complaint" | "diagnosis") =>
    key === OTHER ? (which === "complaint" ? "Other complaints" : "Other diagnoses") : key;
  const shortName = (key: string, which: "complaint" | "diagnosis") =>
    key === OTHER && narrow ? "Other" : name(key, which);

  // Bands leave each complaint in the order of their diagnoses and arrive in the order of their
  // complaints, which keeps crossings down.
  const leftCursor = new Map([...leftBoxes].map(([key, b]) => [key, b.y]));
  const rightCursor = new Map([...rightBoxes].map(([key, b]) => [key, b.y]));
  const bands = links
    .map((link) => ({ c: link.complaint ?? OTHER, d: link.diagnosis ?? OTHER, n: link.count }))
    .sort(
      (a, b) =>
        right.keys.indexOf(a.d) - right.keys.indexOf(b.d) || left.keys.indexOf(a.c) - left.keys.indexOf(b.c),
    )
    .map((band) => {
      const h = Math.max(1.5, band.n * scale);
      const ya = leftCursor.get(band.c) ?? 0;
      const yb = rightCursor.get(band.d) ?? 0;
      leftCursor.set(band.c, ya + h);
      rightCursor.set(band.d, yb + h);
      const a = x0 + NODE;
      const mid = (a + x1) / 2;
      return {
        ...band,
        path: `M${a} ${ya} C${mid} ${ya} ${mid} ${yb} ${x1} ${yb} L${x1} ${yb + h} C${mid} ${yb + h} ${mid} ${ya + h} ${a} ${ya + h} Z`,
      };
    });

  const traced = (band: { c: string; d: string }) =>
    focus !== null && (focus.side === "complaint" ? band.c === focus.key : band.d === focus.key);

  const caption = (() => {
    if (!focus) return "Point at a complaint or a diagnosis to trace it.";
    const label = name(focus.key, focus.side);
    if (focus.side === "complaint") {
      const to = links
        .filter((link) => (link.complaint ?? OTHER) === focus.key)
        .sort((a, b) => b.count - a.count)
        .map((link): [string, number] => [
          link.diagnosis ? lower(link.diagnosis) : "other diagnoses",
          link.count,
        ]);
      const moved = focus.key === OTHER ? null : movement(focus.key, complaints, previousComplaints);
      return `${label}${moved ? `: ${moved}` : ""}. Diagnosed as ${listed(to)}.`;
    }
    const from = links
      .filter((link) => (link.diagnosis ?? OTHER) === focus.key)
      .sort((a, b) => b.count - a.count)
      .map((link): [string, number] => [
        link.complaint ? lower(link.complaint) : "other complaints",
        link.count,
      ]);
    const moved = focus.key === OTHER ? null : movement(focus.key, diagnoses, previousDiagnoses);
    return `${label}${moved ? `: ${moved}` : ""}. Came with ${listed(from)}.`;
  })();

  const pointer = (next: Focus) => ({
    onPointerEnter: (event: PointerEvent) => event.pointerType === "mouse" && setFocus(next),
    onPointerLeave: (event: PointerEvent) => event.pointerType === "mouse" && setFocus(null),
    // Touch: a tap traces, a second tap on the same thing clears it.
    onPointerDown: (event: PointerEvent) =>
      event.pointerType !== "mouse" &&
      setFocus((current) =>
        current && next && current.side === next.side && current.key === next.key ? null : next,
      ),
  });

  // The number beside a name is its visits (from the top lists). The bands are sized by links, so a visit
  // with two complaints and one diagnosis gives that diagnosis two bands but one visit.
  const visitsOf = (key: string, which: "complaint" | "diagnosis", fallback: number | undefined) => {
    if (key === OTHER) return fallback;
    const rows = which === "complaint" ? complaints : diagnoses;
    return rows.find((row) => row.label.toLowerCase() === key.toLowerCase())?.count ?? fallback;
  };

  const labels = (which: "complaint" | "diagnosis") => {
    const s = which === "complaint" ? left : right;
    const boxes = which === "complaint" ? leftBoxes : rightBoxes;
    return s.keys.map((key) => {
      const b = boxes.get(key)!;
      const on = focus?.side === which && focus.key === key;
      const text = name(key, which);
      return (
        <text
          key={`${which}-${key}`}
          x={which === "complaint" ? x0 - 10 : x1 + NODE + 10}
          y={b.y + b.h / 2}
          dominantBaseline="central"
          textAnchor={which === "complaint" ? "end" : "start"}
          className={cn(
            "cursor-default transition-colors duration-300",
            narrow ? "text-[12px]" : "text-[13px]",
            key === OTHER ? "fill-ink-muted" : on ? "fill-ink-heading font-medium" : "fill-ink-body",
          )}
          {...pointer({ side: which, key })}
        >
          <title>{text}</title>
          {fit(shortName(key, which))}
          <tspan dx={6} className="fill-ink-muted font-mono text-[11px]">
            {visitsOf(key, which, s.totals.get(key))}
          </tspan>
        </text>
      );
    });
  };

  return (
    <div ref={box}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-w-full"
        aria-hidden
      >
        <defs>
          <clipPath id={clipId}>
            <motion.rect
              x={0}
              y={0}
              height={height}
              initial={{ width: reduced ? width : 0 }}
              animate={{ width }}
              transition={{ duration: reduced ? 0 : 1.1, ease: [0.65, 0, 0.35, 1] }}
            />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {bands.map((band) => (
            <path
              key={`${band.c}-${band.d}`}
              d={band.path}
              className={cn(
                "transition-[fill,opacity] duration-300",
                traced(band)
                  ? "fill-clay opacity-45"
                  : cn("fill-chart-1", focus ? "opacity-[0.06]" : "opacity-[0.16] dark:opacity-[0.12]"),
              )}
              {...pointer({ side: "complaint", key: band.c })}
            />
          ))}
        </g>
        {[...leftBoxes].map(([key, b]) => (
          <rect
            key={`l-${key}`}
            x={x0}
            y={b.y}
            width={NODE}
            height={b.h}
            rx={3}
            className={key === OTHER ? "fill-line-strong" : "fill-chart-1 dark:fill-chart-1/60"}
          />
        ))}
        {[...rightBoxes].map(([key, b]) => (
          <rect
            key={`r-${key}`}
            x={x1}
            y={b.y}
            width={NODE}
            height={b.h}
            rx={3}
            className={key === OTHER ? "fill-line-strong" : "fill-chart-1 dark:fill-chart-1/60"}
          />
        ))}
        {labels("complaint")}
        {labels("diagnosis")}
      </svg>

      <p aria-hidden className="mt-4 min-h-10 text-sm leading-relaxed text-ink-body">
        {caption}
      </p>

      {/* sr-only on the wrapper: a <table> ignores the 1px width and would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>Chief complaints and the diagnoses recorded on the same visits</caption>
          <thead>
            <tr>
              <th scope="col">Complaint</th>
              <th scope="col">Diagnosis</th>
              <th scope="col">Visits</th>
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <tr key={`${link.complaint}-${link.diagnosis}`}>
                <td>{link.complaint ?? "Other complaints"}</td>
                <td>{link.diagnosis ?? "Other diagnoses"}</td>
                <td>{link.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
