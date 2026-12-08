"use client";

/**
 * ClinicClock: the clinic's opening hours on a 24-hour clock face (midnight at the top). The outer
 * arc is the opening hours, with Open and Close handles you drag (or focus and move with the arrow
 * keys, 15 minutes a step); its dots are the appointment slots. The inner ring shows, for one opening
 * day at a time, when a doctor is in (pine) and when nobody is (clay), from the doctors' weekly
 * schedules; "Doctors, Monday ‹ ›" steps through the days. A clay hand marks the time now. The
 * hours and slot count read out in the middle. Our own drawing (in the spirit of the dashboard's
 * visits dial). Design record: docs/design/README.md ("Clinic settings", option G).
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { useNow } from "@/hooks/use-now";
import { CLINIC_TIME_ZONE } from "@/lib/patients/format";
import { DAY_NAMES, clockLabel, doctorGaps, rangeLabel, type ClinicWeek } from "@/lib/staff/rota";
import type { Staff } from "@/lib/staff/types";

const C = 170;
const RH = 122; // opening hours ring
const RD = 98; // doctors ring
const STEP = 15;
const MIN_OPEN = 60;
/** The viewBox is wider than the clock so the "6 am" and "6 pm" labels fit. */
const VIEW = { x: -24, w: 388, h: 340 };

const angle = (minutes: number) => (minutes / 1440) * 2 * Math.PI - Math.PI / 2;
const point = (minutes: number, r: number) =>
  [C + r * Math.cos(angle(minutes)), C + r * Math.sin(angle(minutes))] as const;
function arc(from: number, to: number, r: number) {
  const [x0, y0] = point(from, r);
  const [x1, y1] = point(to, r);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${to - from > 720 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Minutes after midnight in clinic time. */
function clinicMinutes(now: Date): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: CLINIC_TIME_ZONE,
  })
    .format(now)
    .split(":")
    .map(Number);
  return h * 60 + m;
}

export function ClinicClock({
  open,
  close,
  slot,
  days,
  staff,
  onChange,
}: {
  open: number;
  close: number;
  slot: number;
  days: number[];
  staff: Staff[];
  onChange: (hours: { open?: number; close?: number }) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<"open" | "close" | null>(null);
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const now = useNow(60_000);
  const nowMinutes = now ? clinicMinutes(now) : null;

  const setOpen = (m: number) => onChange({ open: Math.max(0, Math.min(m, close - MIN_OPEN)) });
  const setClose = (m: number) => onChange({ close: Math.min(1440 - STEP, Math.max(m, open + MIN_OPEN)) });

  const minutesAt = (event: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return null;
    const x = ((event.clientX - box.left) / box.width) * VIEW.w + VIEW.x - C;
    const y = ((event.clientY - box.top) / box.height) * VIEW.h - C;
    const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
    return Math.round(((turn / (2 * Math.PI)) * 1440) / STEP) * STEP;
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const m = minutesAt(event);
    if (m === null) return;
    if (drag === "open") setOpen(m);
    else setClose(m);
  };
  const keys = (which: "open" | "close") => (event: KeyboardEvent) => {
    const step = ["ArrowRight", "ArrowUp"].includes(event.key)
      ? STEP
      : ["ArrowLeft", "ArrowDown"].includes(event.key)
        ? -STEP
        : 0;
    if (!step) return;
    event.preventDefault();
    if (which === "open") setOpen(open + step);
    else setClose(close + step);
  };

  const week: ClinicWeek = { open: [open, close], days };
  const day = chosenDay !== null && days.includes(chosenDay) ? chosenDay : days[0];
  const gaps = day === undefined ? [] : doctorGaps(staff, week, day);
  const slots = Math.floor((close - open) / slot);
  const hours = (close - open) / 60;
  const stepDay = (direction: 1 | -1) => {
    if (day === undefined) return;
    const i = days.indexOf(day);
    setChosenDay(days[(i + direction + days.length) % days.length]);
  };

  return (
    <div className="flex flex-col items-center">
      <svg
        ref={svg}
        viewBox={`${VIEW.x} 0 ${VIEW.w} ${VIEW.h}`}
        className="w-full max-w-[18rem] touch-none select-none"
        onPointerMove={move}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
      >
        <title>{`Open ${rangeLabel([open, close])}`}</title>
        <circle cx={C} cy={C} r={RH} fill="none" className="stroke-subtle" strokeWidth={24} />
        {Array.from({ length: 24 }, (_, h) => {
          const [ax, ay] = point(h * 60, RH + 18);
          const [bx, by] = point(h * 60, RH + (h % 6 ? 22 : 27));
          return (
            <line
              key={h}
              x1={ax}
              y1={ay}
              x2={bx}
              y2={by}
              className="stroke-line-strong"
              strokeWidth={h % 6 ? 1 : 1.5}
            />
          );
        })}
        {[0, 6, 12, 18].map((h) => {
          const [lx, ly] = point(h * 60, RH + 40);
          return (
            <text
              key={h}
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-ink-muted font-mono text-[13px]"
            >
              {clockLabel(h * 60)}
            </text>
          );
        })}

        {/* Opening hours, with one dot per appointment slot. */}
        <path
          d={arc(open, close, RH)}
          fill="none"
          className="stroke-accent-soft"
          strokeWidth={24}
          strokeLinecap="round"
        />
        {slots <= 120
          ? Array.from({ length: slots }, (_, k) => {
              const [sx, sy] = point(open + k * slot, RH);
              return <circle key={k} cx={sx} cy={sy} r={1.5} className="fill-chart-1/70" />;
            })
          : null}

        {/* Doctors in on the chosen day: pine where a doctor is in, clay where nobody is. */}
        {day !== undefined ? (
          <>
            <path
              d={arc(open, close, RD)}
              fill="none"
              className="stroke-chart-1 dark:stroke-chart-1/60"
              strokeWidth={6}
              strokeLinecap="round"
            />
            {gaps.map(([a, b]) => (
              <path key={a} d={arc(a, b, RD)} fill="none" className="stroke-clay" strokeWidth={6} />
            ))}
          </>
        ) : null}

        {nowMinutes !== null ? (
          <line
            x1={C}
            y1={C}
            x2={point(nowMinutes, RD - 14)[0]}
            y2={point(nowMinutes, RD - 14)[1]}
            className="stroke-clay/70"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        ) : null}
        <circle cx={C} cy={C} r={2.5} className="fill-clay" />

        {(["open", "close"] as const).map((which) => {
          const value = which === "open" ? open : close;
          const [hx, hy] = point(value, RH);
          return (
            <g
              key={which}
              role="slider"
              tabIndex={0}
              aria-label={which === "open" ? "Opening time" : "Closing time"}
              aria-valuenow={value}
              aria-valuemin={0}
              aria-valuemax={1440}
              aria-valuetext={clockLabel(value)}
              onPointerDown={(event) => {
                (event.currentTarget as Element).setPointerCapture(event.pointerId);
                setDrag(which);
              }}
              onKeyDown={keys(which)}
              className="cursor-grab outline-none active:cursor-grabbing [&:focus-visible>circle:first-child]:stroke-sage"
            >
              <circle cx={hx} cy={hy} r={14} className="fill-card stroke-chart-1" strokeWidth={2.5} />
              <text
                x={hx}
                y={hy}
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-none fill-ink-heading text-[9px] font-medium"
              >
                {which === "open" ? "Open" : "Close"}
              </text>
            </g>
          );
        })}

        <text x={C} y={C - 10} textAnchor="middle" className="fill-ink-heading font-display text-[30px]">
          {rangeLabel([open, close])}
        </text>
        <text x={C} y={C + 20} textAnchor="middle" className="fill-ink-muted text-[14px]">
          {hours % 1 ? hours.toFixed(1) : hours} hours, {slots} slots
        </text>
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        {day !== undefined ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous opening day"
              onClick={() => stepDay(-1)}
              className="grid size-6 place-items-center rounded-pill hover:bg-subtle"
            >
              ‹
            </button>
            <span className="w-32 text-center whitespace-nowrap text-ink-heading" aria-live="polite">
              Doctors, {DAY_NAMES[day]}
            </span>
            <button
              type="button"
              aria-label="Next opening day"
              onClick={() => stepDay(1)}
              className="grid size-6 place-items-center rounded-pill hover:bg-subtle"
            >
              ›
            </button>
          </span>
        ) : null}
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-1.5 w-4 rounded-pill bg-chart-1" /> A doctor is in
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-1.5 w-4 rounded-pill bg-clay" /> No doctor
        </span>
      </div>
      <p className="sr-only">
        {day !== undefined
          ? gaps.length
            ? `On ${DAY_NAMES[day]} no doctor is in from ${gaps.map(rangeLabel).join(" and from ")}.`
            : `On ${DAY_NAMES[day]} a doctor is in for every opening hour.`
          : "The clinic is closed every day."}
      </p>
    </div>
  );
}
