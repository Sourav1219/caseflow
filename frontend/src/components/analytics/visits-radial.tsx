"use client";

/**
 * VisitsRadial: the period as a dial. Days run clockwise from the top like a clock; each day's visits
 * are dots stepping outwards (new visits in --chart-1 nearest the centre, follow-ups in --chart-2
 * beyond), closed days are a short dashed tick, an open day without visits a hollow dot. Mondays are
 * numbered inside the ring, today's number is ringed, the total sits in the middle and shows the
 * hovered (or arrow-key selected) day instead. Periods longer than ~3 months use one spoke per week
 * (`weeklyBuckets` in view.ts), and spokes with too many visits for dots are drawn as solid two-part strokes.
 * Screen readers get a table. Dots settle in once, round the dial (off for reduced motion).
 */
import { format, getISODay, parseISO } from "date-fns";
import { useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

import type { DayCount } from "./view";

const SIZE = 420;
const C = SIZE / 2;
const INNER = 72;
/** Above this many visits on one spoke, dots get too cramped and the spoke becomes a solid stroke. */
const MAX_DOTS = 14;
/** Rounded so the server and browsers print identical SVG numbers (Math.cos differs in the last digits). */
const r2 = (n: number) => Math.round(n * 100) / 100;

export function VisitsRadial({
  days,
  openWeekdays,
  today,
  label,
  unit = "day",
}: {
  days: DayCount[];
  openWeekdays: number[];
  today: string;
  /** Under the total, e.g. "1 to 30 Nov". */
  label: string;
  /** "week" when `days` are weekly buckets (see weeklyBuckets). */
  unit?: "day" | "week";
}) {
  const [active, setActive] = useState<number | null>(null);
  const weekly = unit === "week";
  const max = Math.max(1, ...days.map((day) => day.visits));
  const solid = max > MAX_DOTS;
  const base = INNER + 22;
  const room = C - base - 22;
  const step = Math.min(19, room / Math.max(max, 4));
  // Dot size: limited by the spacing along a spoke and by the gap between spokes at the inner ring.
  const dot = Math.max(2.5, Math.min(7, step * 0.4, ((2 * Math.PI * base) / days.length) * 0.34));
  const total = days.reduce((sum, day) => sum + day.visits, 0);
  // Crop the dial to what it holds, so a quiet period is a compact dial, not a big empty frame. The
  // container shrinks with it, keeping one SVG unit the same size on screen.
  const extent = Math.min(C, (solid ? base + room : base + (Math.max(max, 3) - 1) * step) + dot + 18);
  const angle = (index: number) => -Math.PI / 2 + ((index + 0.5) / days.length) * 2 * Math.PI;
  const point = (index: number, radius: number) =>
    [r2(C + radius * Math.cos(angle(index))), r2(C + radius * Math.sin(angle(index)))] as const;
  const wedge = (index: number) => {
    const a0 = -Math.PI / 2 + (index / days.length) * 2 * Math.PI;
    const a1 = -Math.PI / 2 + ((index + 1) / days.length) * 2 * Math.PI;
    const outer = extent - 4;
    const at = (a: number, r: number) => `${r2(C + r * Math.cos(a))} ${r2(C + r * Math.sin(a))}`;
    return `M${at(a0, INNER)} L${at(a0, outer)} A${outer} ${outer} 0 0 1 ${at(a1, outer)} L${at(a1, INNER)} A${INNER} ${INNER} 0 0 0 ${at(a0, INNER)} Z`;
  };
  const isOpen = (day: DayCount) => weekly || openWeekdays.includes(getISODay(parseISO(day.date)) - 1);
  const holdsToday = (day: DayCount, index: number) =>
    weekly ? day.date <= today && (days[index + 1]?.date ?? "9999") > today : day.date === today;
  const labelFor = (day: DayCount, index: number) => {
    const date = parseISO(day.date);
    // Long periods name the months; up to ~6 weeks, Mondays and today are numbered.
    if (weekly || days.length > 45) {
      const previous = days[index - 1];
      return !previous || parseISO(previous.date).getMonth() !== date.getMonth() ? format(date, "MMM") : null;
    }
    return getISODay(date) === 1 || day.date === today ? String(date.getDate()) : null;
  };
  const describe = (day: DayCount) =>
    weekly ? `Week of ${format(parseISO(day.date), "d MMM")}` : format(parseISO(day.date), "EEE d MMM");
  const shown = active === null ? null : days[active];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (move !== undefined) {
      event.preventDefault();
      setActive((current) =>
        current === null ? (move > 0 ? 0 : days.length - 1) : (current + move + days.length) % days.length,
      );
    } else if (event.key === "Escape") {
      setActive(null);
    }
  };

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`Visits ${weekly ? "per week" : "per day"} dial. Use the arrow keys to read each ${unit}.`}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      onPointerLeave={() => setActive(null)}
      className="relative mx-auto w-full rounded-pill outline-none focus-visible:shadow-[var(--focus-ring)]"
      style={{ maxWidth: `${((extent * 2) / SIZE) * 30}rem` }}
    >
      <svg
        viewBox={`${C - extent} ${C - extent} ${extent * 2} ${extent * 2}`}
        className="block w-full"
        aria-hidden
      >
        <circle cx={C} cy={C} r={INNER} className="fill-subtle" />
        <circle cx={C} cy={C} r={INNER + 8} fill="none" className="stroke-line" strokeWidth="1" />
        {days.map((day, index) => {
          const [lx, ly] = point(index, INNER - 12);
          const text = labelFor(day, index);
          const now = holdsToday(day, index);
          let marks;
          if (!isOpen(day)) {
            const [x1, y1] = point(index, base - 6);
            const [x2, y2] = point(index, base + 8);
            marks = (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className="stroke-line-strong"
                strokeWidth="2"
                strokeDasharray="2 3"
                strokeLinecap="round"
              />
            );
          } else if (day.visits === 0) {
            const [x, y] = point(index, base);
            marks = (
              <circle
                cx={x}
                cy={y}
                r={dot - 0.75}
                fill="none"
                className="stroke-line-strong"
                strokeWidth="1.5"
              />
            );
          } else if (solid) {
            // Two-part stroke: new visits from the ring outwards, then follow-ups.
            const length = (visits: number) => (visits / max) * room;
            const [x0, y0] = point(index, base);
            const [x1, y1] = point(index, base + length(day.new));
            const [x2, y2] = point(index, base + length(day.visits));
            marks = (
              <g
                className="motion-safe:animate-cell-in"
                style={{
                  transformBox: "fill-box",
                  transformOrigin: "center",
                  animationDelay: `${index * 12}ms`,
                }}
              >
                {day.new ? (
                  <line
                    x1={x0}
                    y1={y0}
                    x2={x1}
                    y2={y1}
                    className="stroke-chart-1"
                    strokeWidth={dot * 2}
                    strokeLinecap="round"
                  />
                ) : null}
                {day.follow_up ? (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    className="stroke-chart-2"
                    strokeWidth={dot * 2}
                    strokeLinecap="round"
                  />
                ) : null}
              </g>
            );
          } else {
            marks = Array.from({ length: day.visits }, (_, n) => {
              const [x, y] = point(index, base + n * step);
              return (
                <circle
                  key={n}
                  cx={x}
                  cy={y}
                  r={dot}
                  className={cn(n < day.new ? "fill-chart-1" : "fill-chart-2", "motion-safe:animate-cell-in")}
                  style={{
                    transformBox: "fill-box",
                    transformOrigin: "center",
                    animationDelay: `${index * 30 + n * 45}ms`,
                  }}
                />
              );
            });
          }
          return (
            <g key={day.date}>
              {active === index ? <path d={wedge(index)} className="fill-subtle" /> : null}
              {marks}
              {text ? (
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={cn(
                    "font-mono text-[10px]",
                    now ? "fill-ink-heading font-semibold" : "fill-ink-muted",
                  )}
                >
                  {text}
                </text>
              ) : null}
              {now && days.length <= 45 ? (
                <circle cx={lx} cy={ly} r="9" fill="none" className="stroke-ink-heading" strokeWidth="1.5" />
              ) : null}
              <path d={wedge(index)} fill="transparent" onPointerEnter={() => setActive(index)} />
            </g>
          );
        })}
      </svg>

      <div
        aria-live="polite"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
      >
        {shown ? (
          <>
            <span className="font-display text-4xl leading-none text-ink-heading">{shown.visits}</span>
            <span className="mt-1 text-xs text-ink-muted">{describe(shown)}</span>
            <span className="text-[11px] text-ink-muted">
              {isOpen(shown) ? `${shown.new} new, ${shown.follow_up} follow-up` : "Clinic closed"}
            </span>
          </>
        ) : (
          <>
            <span
              className={cn(
                "font-display leading-none text-ink-heading",
                weekly ? "text-3xl" : days.length > 45 ? "text-4xl" : "text-5xl",
              )}
            >
              {total}
            </span>
            <span className="mt-1 text-xs text-ink-muted">{total === 1 ? "visit" : "visits"}</span>
            <span className="text-[11px] text-ink-muted">{label}</span>
          </>
        )}
      </div>

      {/* sr-only on the wrapper: a <table> ignores the 1px width and would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>Completed visits per {unit}</caption>
          <thead>
            <tr>
              <th scope="col">{weekly ? "Week starting" : "Date"}</th>
              <th scope="col">New visits</th>
              <th scope="col">Follow-ups</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{format(parseISO(day.date), weekly ? "d MMMM" : "EEEE d MMMM")}</th>
                <td>{day.new}</td>
                <td>{day.follow_up}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
