"use client";

/**
 * VisitsPulse: visits per day as an ECG strip on the card. ECG grid paper in the line colours; every
 * day of the period is one P-QRS-T beat whose spike height is that day's completed visits; closed days
 * run flat over a hatched band. Hover a day to mark its beat and read its split; screen readers get a
 * table. The trace is wiped in once, left to right (off for reduced motion).
 */
import { format, getISODay, parseISO } from "date-fns";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

import { Hatch } from "@/components/analytics/hatch";
import type { DayCount } from "@/components/analytics/view";

const W = 1000;
const H = 180;
const BASE = 138;

export function VisitsPulse({
  days,
  openWeekdays,
  today,
}: {
  days: DayCount[];
  openWeekdays: number[];
  today: string;
}) {
  const grid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((day) => day.visits));
  const step = W / days.length;
  const isOpen = (day: DayCount) => openWeekdays.includes(getISODay(parseISO(day.date)) - 1);
  const amplitude = (day: DayCount) => 14 + (day.visits / max) * 104;

  let d = `M0 ${BASE}`;
  days.forEach((day, index) => {
    const at = (fraction: number) => (index * step + fraction * step).toFixed(1);
    if (!isOpen(day) || day.visits === 0) {
      d += ` L${at(1)} ${BASE}`;
      return;
    }
    const a = amplitude(day);
    d +=
      ` L${at(0.16)} ${BASE} Q${at(0.23)} ${BASE - a * 0.14} ${at(0.3)} ${BASE}` +
      ` L${at(0.42)} ${BASE} L${at(0.46)} ${BASE + a * 0.1} L${at(0.51)} ${BASE - a}` +
      ` L${at(0.56)} ${BASE + a * 0.2} L${at(0.61)} ${BASE}` +
      ` L${at(0.68)} ${BASE} Q${at(0.78)} ${BASE - a * 0.22} ${at(0.88)} ${BASE} L${at(1)} ${BASE}`;
  });
  const hovered = hover === null ? null : days[hover];

  return (
    <div>
      <div className="relative" onPointerLeave={() => setHover(null)}>
        {/* closed-day bands */}
        <div aria-hidden className="absolute inset-x-0 top-0 flex h-48">
          {days.map((day) => (
            <span key={day.date} className="relative flex-1">
              {!isOpen(day) ? <Hatch className="opacity-50" gap={5} /> : null}
            </span>
          ))}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="relative block h-48 w-full"
          aria-hidden
        >
          <defs>
            <pattern id={`${grid}-minor`} width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M10 0H0V10" fill="none" className="stroke-line-soft" strokeWidth="1" />
            </pattern>
            <pattern id={`${grid}-major`} width="50" height="50" patternUnits="userSpaceOnUse">
              <rect width="50" height="50" fill={`url(#${grid}-minor)`} />
              <path d="M50 0H0V50" fill="none" className="stroke-line" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${grid}-major)`} />
        </svg>
        {/* The trace sits in its own layer and is revealed by a left-to-right wipe (a dash-offset
            draw breaks when the SVG is stretched with non-scaling strokes). */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 block h-48 w-full motion-safe:animate-[cf-wipe_1.8s_cubic-bezier(0.65,0,0.35,1)_both]"
          aria-hidden
        >
          <path
            d={d}
            fill="none"
            className="stroke-chart-1"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* hover columns, beat marker and read-out */}
        <div className="absolute inset-x-0 top-0 flex h-48">
          {days.map((day, index) => {
            const peak =
              isOpen(day) && day.visits > 0 ? ((BASE - amplitude(day)) / H) * 100 : (BASE / H) * 100;
            return (
              <span
                key={day.date}
                aria-hidden
                className={cn(
                  "relative flex-1",
                  hover === index && "bg-subtle/60",
                  day.date === today && "border-r-2 border-ink-heading/30",
                )}
                onPointerEnter={() => setHover(index)}
              >
                {hover === index ? (
                  <span
                    className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-chart-1 bg-card"
                    style={{ top: `${peak}%` }}
                  />
                ) : null}
              </span>
            );
          })}
        </div>
        {hovered ? (
          <div
            role="presentation"
            className="pointer-events-none absolute top-1 z-10 w-max -translate-x-1/2 rounded-sm bg-inverse px-3 py-2 text-xs text-on-inverse-body shadow-card"
            style={{ left: `${((hover ?? 0) + 0.5) * (100 / days.length)}%` }}
          >
            <p className="font-medium text-on-inverse">{format(parseISO(hovered.date), "EEE d MMM")}</p>
            {!isOpen(hovered) ? (
              <p>Clinic closed</p>
            ) : hovered.visits ? (
              <p>
                {hovered.visits} visit{hovered.visits === 1 ? "" : "s"}: {hovered.new} first,{" "}
                {hovered.follow_up} follow-up
              </p>
            ) : (
              <p>No completed visits</p>
            )}
          </div>
        ) : null}
      </div>

      <div aria-hidden className="mt-2 flex text-[10px] text-ink-muted">
        {days.map((day, index) => {
          const monday = getISODay(parseISO(day.date)) === 1;
          const first = index === 0 && !(days[1] && getISODay(parseISO(days[1].date)) === 1);
          return (
            <span key={day.date} className="relative flex-1">
              {monday || first ? (
                <span className="absolute left-0 font-mono whitespace-nowrap">
                  {format(parseISO(day.date), "d MMM")}
                </span>
              ) : null}
            </span>
          );
        })}
      </div>
      <p aria-hidden className="mt-7 text-xs text-ink-muted">
        Each beat is a day; the taller the beat, the more completed visits. Hatched days the clinic was
        closed.
      </p>

      <div className="sr-only">
        <table>
          <caption>Completed visits per day</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Visits</th>
              <th scope="col">First visits</th>
              <th scope="col">Follow-ups</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{format(parseISO(day.date), "EEEE d MMMM")}</th>
                <td>{day.visits}</td>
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
