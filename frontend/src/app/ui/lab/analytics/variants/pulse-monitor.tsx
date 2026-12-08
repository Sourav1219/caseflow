"use client";

/**
 * Option A, "Clinic pulse": the period's figures as a patient monitor. ECG grid paper on the inverse
 * panel; every day of the period is one heartbeat whose spike height is that day's completed visits,
 * closed days run flat. Below, monitor read-outs: value in mono, change in words, and a segmented level
 * meter (Watermelon UI credit-usage-card's segment bar, stood upright) for shares, a dial for
 * consultation length against the slot. The trace sweeps in once (skipped for reduced motion).
 */
import { format, parseISO } from "date-fns";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import type { AnalyticsView } from "@/components/analytics/view";
import { cn } from "@/lib/utils";

import { changeText, followUps, isOpen, percent, type ChangeKind } from "./shared";

const W = 1000;
const H = 150;
const BASE = 104;

/** One P-QRS-T complex per day, scaled by visits; a flat line for closed or empty days. */
function tracePath(view: AnalyticsView) {
  const days = view.per_day;
  const max = Math.max(1, ...days.map((day) => day.visits));
  const step = W / days.length;
  let d = `M0 ${BASE}`;
  days.forEach((day, index) => {
    const x = index * step;
    const at = (fraction: number) => (x + fraction * step).toFixed(1);
    if (!isOpen(view, day) || day.visits === 0) {
      d += ` L${at(1)} ${BASE}`;
      return;
    }
    const a = 12 + (day.visits / max) * 78;
    d +=
      ` L${at(0.16)} ${BASE} Q${at(0.23)} ${BASE - a * 0.16} ${at(0.3)} ${BASE}` + // P wave
      ` L${at(0.42)} ${BASE} L${at(0.46)} ${BASE + a * 0.12} L${at(0.51)} ${BASE - a}` + // Q, R
      ` L${at(0.56)} ${BASE + a * 0.26} L${at(0.61)} ${BASE}` + // S
      ` L${at(0.68)} ${BASE} Q${at(0.78)} ${BASE - a * 0.26} ${at(0.88)} ${BASE} L${at(1)} ${BASE}`; // T wave
  });
  return d;
}

function Change({ now, before, kind }: { now: number; before: number; kind: ChangeKind }) {
  const { direction, text } = changeText(now - before, kind);
  const Icon = direction === "same" ? MinusIcon : direction === "up" ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-on-inverse-body">
      <Icon className="size-3.5" aria-hidden />
      {text}
    </p>
  );
}

/** Upright segmented level meter: `share` of 10 segments lit. */
function Level({ share }: { share: number }) {
  const lit = Math.round(share * 10);
  return (
    <span aria-hidden className="flex h-14 w-2.5 flex-col-reverse gap-[3px]">
      {Array.from({ length: 10 }, (_, index) => (
        <span
          key={index}
          className={cn("flex-1 rounded-[2px]", index < lit ? "bg-on-inverse" : "bg-on-inverse-line")}
        />
      ))}
    </span>
  );
}

/** Half dial 0–2× slot: arc to the average, a tick where the slot ends. */
function Dial({ minutes, slot }: { minutes: number; slot: number }) {
  const r = 26;
  const share = Math.min(minutes / (slot * 2), 1);
  const angle = Math.PI * (1 - share);
  const x = Math.round((30 + r * Math.cos(angle)) * 100) / 100;
  const y = Math.round((32 - r * Math.sin(angle)) * 100) / 100;
  return (
    <svg aria-hidden viewBox="0 0 60 36" className="h-10 w-16 overflow-visible">
      <path
        d="M4 32 A26 26 0 0 1 56 32"
        fill="none"
        className="stroke-on-inverse-line"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d={`M4 32 A26 26 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`}
        fill="none"
        className="stroke-on-inverse"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="30"
        y1="2"
        x2="30"
        y2="10"
        className="stroke-on-inverse-accent"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Readout({
  label,
  value,
  change,
  meter,
  wide,
}: {
  label: string;
  value: ReactNode;
  change: ReactNode;
  meter?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3 px-5 py-4", wide && "lg:col-span-2")}>
      <div className="min-w-0">
        <dt className="text-xs text-on-inverse-body">{label}</dt>
        <dd className="mt-1 font-mono text-3xl leading-none tracking-tight text-on-inverse tabular-nums">
          {value}
        </dd>
        <dd>{change}</dd>
      </div>
      {meter ? <dd className="shrink-0">{meter}</dd> : null}
    </div>
  );
}

export function PulseMonitor({ data }: { data: AnalyticsView }) {
  const grid = useId();
  const { totals: now, previous: before } = data;
  const fu = followUps(data);
  const weeks = data.per_day.filter((_, index) => index % 7 === 0);
  return (
    <section
      aria-label="The period at a glance"
      className="overflow-hidden rounded-lg bg-inverse text-on-inverse shadow-card"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-5">
        <h3 className="font-display text-xl text-on-inverse">Clinic pulse</h3>
        <p className="text-xs text-on-inverse-body">
          Each beat is a day; the taller the beat, the more visits that day
        </p>
      </header>

      <div className="relative mx-6 mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-36 w-full"
          role="img"
          aria-label="Visits per day as heartbeats"
        >
          <defs>
            <pattern id={`${grid}-minor`} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M10 0H0V10"
                fill="none"
                className="stroke-on-inverse-line"
                strokeWidth="0.6"
                opacity="0.6"
              />
            </pattern>
            <pattern id={`${grid}-major`} width="50" height="50" patternUnits="userSpaceOnUse">
              <rect width="50" height="50" fill={`url(#${grid}-minor)`} />
              <path d="M50 0H0V50" fill="none" className="stroke-on-inverse-line" strokeWidth="1.2" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${grid}-major)`} />
          <path
            d={tracePath(data)}
            pathLength={1}
            fill="none"
            className="stroke-on-inverse motion-safe:animate-[cf-trace_1.6s_cubic-bezier(0.65,0,0.35,1)_both]"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ strokeDasharray: 1 }}
          />
        </svg>
        <div aria-hidden className="mt-1.5 flex text-[10px] text-on-inverse-body">
          {weeks.map((day) => (
            <span key={day.date} className="flex-1">
              {format(parseISO(day.date), "d MMM")}
            </span>
          ))}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 border-t border-on-inverse-line sm:grid-cols-2 lg:grid-cols-4 [&>div]:border-on-inverse-line max-lg:[&>div]:border-b lg:[&>div:not(:last-child)]:border-r">
        <Readout
          label="Visits"
          value={now.visits}
          change={<Change now={now.visits} before={before.visits} kind="count" />}
          meter={
            <span className="block text-right text-xs leading-relaxed text-on-inverse-body">
              {now.visits - fu} first
              <br />
              {fu} follow-up
            </span>
          }
        />
        <Readout
          label="Patients seen"
          value={now.patients}
          change={<Change now={now.patients} before={before.patients} kind="count" />}
          meter={
            <span className="flex items-end gap-2">
              <span className="text-right text-xs leading-relaxed text-on-inverse-body">
                {now.new_patients} new
                <br />
                {percent(now.new_patients / now.patients)}%
              </span>
              <Level share={now.new_patients / now.patients} />
            </span>
          }
        />
        <Readout
          label="Missed bookings"
          value={`${percent(now.no_show_rate, 1)}%`}
          change={<Change now={now.no_show_rate * 100} before={before.no_show_rate * 100} kind="points" />}
          meter={<Level share={now.no_show_rate} />}
        />
        <Readout
          label="Consultation"
          value={
            <>
              {now.avg_consultation_minutes ?? "–"}
              <span className="ml-1 font-sans text-sm text-on-inverse-body">min</span>
            </>
          }
          change={
            <Change
              now={now.avg_consultation_minutes ?? 0}
              before={before.avg_consultation_minutes ?? 0}
              kind="minutes"
            />
          }
          meter={
            <span className="flex flex-col items-center gap-0.5">
              <Dial minutes={now.avg_consultation_minutes ?? 0} slot={data.slot_minutes} />
              <span className="text-[10px] text-on-inverse-body">{data.slot_minutes}-min slot</span>
            </span>
          }
        />
      </dl>
    </section>
  );
}
