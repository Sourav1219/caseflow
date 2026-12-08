"use client";

/**
 * Option B, "Register book": the period's figures written up like a clinic register. A ruled page
 * with a margin rule; visits and patients are hand tally marks (bundles of five, one stroke each,
 * first visits / new patients / attended bookings in --chart-1, follow-ups / returning in --chart-2),
 * missed bookings are crossed circles (shape, not just colour), consultation length is a clock face with the slot shaded. Strokes are
 * steady SVG lines with a small fixed wobble so the page looks written, not printed.
 */
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { AnalyticsView } from "@/components/analytics/view";
import { cn } from "@/lib/utils";

import { changeText, followUps, percent, type ChangeKind } from "./shared";

type Tone = "primary" | "secondary" | "missed";

const STROKE: Record<Tone, string> = {
  primary: "stroke-chart-1",
  secondary: "stroke-chart-2",
  missed: "stroke-chart-2",
};

/** Small fixed wobble per stroke (deterministic, so server and client match). */
const wobble = (n: number) => ((n * 37) % 7) - 3;

function Bundle({ tones, offset }: { tones: Tone[]; offset: number }) {
  const strokes = tones.slice(0, 4);
  const strike = tones[4];
  return (
    <svg aria-hidden viewBox="0 0 30 26" className="h-6.5 w-7.5 shrink-0 overflow-visible">
      {strokes.map((tone, index) => {
        const x = 4 + index * 6.5;
        const tilt = wobble(offset + index) * 0.35;
        return (
          <line
            key={index}
            x1={x + tilt}
            y1={3 + Math.abs(wobble(offset + index + 3)) * 0.3}
            x2={x - tilt}
            y2={23 - Math.abs(wobble(offset + index + 5)) * 0.25}
            className={cn(STROKE[tone], "motion-safe:animate-[cf-trace_260ms_ease-out_both]")}
            strokeWidth="2.2"
            strokeLinecap="round"
            pathLength={1}
            style={{ strokeDasharray: 1, animationDelay: `${(offset + index) * 12}ms` }}
          />
        );
      })}
      {strike ? (
        <line
          x1="0"
          y1={19 + wobble(offset) * 0.3}
          x2="28"
          y2={6 + wobble(offset + 1) * 0.3}
          className={cn(STROKE[strike], "motion-safe:animate-[cf-trace_260ms_ease-out_both]")}
          strokeWidth="2.2"
          strokeLinecap="round"
          pathLength={1}
          style={{ strokeDasharray: 1, animationDelay: `${(offset + 4) * 12}ms` }}
        />
      ) : null}
    </svg>
  );
}

function Tally({ tones }: { tones: Tone[] }) {
  const bundles: Tone[][] = [];
  for (let index = 0; index < tones.length; index += 5) bundles.push(tones.slice(index, index + 5));
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2.5">
      {bundles.map((bundle, index) => (
        <Bundle key={index} tones={bundle} offset={index * 5} />
      ))}
    </div>
  );
}

const marks = (count: number, tone: Tone): Tone[] => Array.from({ length: count }, () => tone);

/** Missed bookings: a crossed circle each, in clay. */
function Missed({ count }: { count: number }) {
  return (
    <div className="flex gap-2">
      {Array.from({ length: count }, (_, index) => (
        <svg key={index} aria-hidden viewBox="0 0 20 20" className="size-5 overflow-visible">
          <circle cx="10" cy="10" r="7.5" fill="none" className="stroke-ink-muted" strokeWidth="2" />
          <line
            x1="5"
            y1="15"
            x2="15"
            y2="5"
            className="stroke-ink-muted"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ))}
    </div>
  );
}

/** Clock face: the slot shaded from 12 o'clock, a hand at the average, a dashed hand at last period. */
function Clock({ minutes, before, slot }: { minutes: number; before: number; slot: number }) {
  const point = (m: number, r: number) => {
    const a = (m / 60) * 2 * Math.PI - Math.PI / 2;
    // Rounded: Math.cos differs in the last digits between the server and browsers (hydration).
    const round = (n: number) => Math.round(n * 100) / 100;
    return [round(50 + r * Math.cos(a)), round(50 + r * Math.sin(a))] as const;
  };
  const [sx, sy] = point(slot, 42);
  const [hx, hy] = point(minutes, 34);
  const [px, py] = point(before, 34);
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="size-28 shrink-0">
      <circle cx="50" cy="50" r="46" className="fill-card stroke-line-strong" strokeWidth="1.5" />
      <path
        d={`M50 50 L50 8 A42 42 0 0 1 ${sx.toFixed(2)} ${sy.toFixed(2)} Z`}
        style={{ fill: "var(--heat-2)" }}
      />
      {Array.from({ length: 60 }, (_, m) => {
        const [x1, y1] = point(m, m % 5 === 0 ? 38 : 41);
        const [x2, y2] = point(m, 44);
        return (
          <line
            key={m}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className={m % 5 === 0 ? "stroke-ink-muted" : "stroke-line-strong"}
            strokeWidth={m % 5 === 0 ? 1.5 : 0.8}
          />
        );
      })}
      <line
        x1="50"
        y1="50"
        x2={px}
        y2={py}
        className="stroke-ink-muted"
        strokeWidth="1.5"
        strokeDasharray="2 2.5"
        strokeLinecap="round"
      />
      <line
        x1="50"
        y1="50"
        x2={hx}
        y2={hy}
        className="stroke-chart-1"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="3.5" className="fill-chart-1" />
    </svg>
  );
}

function Change({ now, before, kind }: { now: number; before: number; kind: ChangeKind }) {
  const { direction, text } = changeText(now - before, kind);
  const Icon = direction === "same" ? MinusIcon : direction === "up" ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <p className="mt-1.5 flex items-center gap-1 text-xs text-ink-muted">
      <Icon className="size-3.5" aria-hidden />
      {text}
    </p>
  );
}

function Key({ tone, children }: { tone: "primary" | "secondary" | "missed" | "slot"; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {tone === "slot" ? (
        <span className="size-3 rounded-[3px]" style={{ background: "var(--heat-2)" }} />
      ) : (
        <span
          className={cn(
            "h-3 w-[3px] rounded-pill",
            tone === "primary" && "bg-chart-1",
            tone === "secondary" && "bg-chart-2",
            tone === "missed" && "bg-ink-muted",
          )}
        />
      )}
      {children}
    </span>
  );
}

function Row({
  label,
  value,
  change,
  keys,
  children,
}: {
  label: string;
  value: ReactNode;
  change: ReactNode;
  keys: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-4 border-b border-line py-6 last:border-b-0 md:grid-cols-[12rem_minmax(0,1fr)]">
      <div>
        <dt className="text-sm text-ink-muted">{label}</dt>
        <dd className="mt-1 font-display text-[2.75rem] leading-none tracking-tight text-ink-heading">
          {value}
        </dd>
        <dd>{change}</dd>
      </div>
      <dd className="min-w-0">
        {children}
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">{keys}</p>
      </dd>
    </div>
  );
}

export function RegisterBook({ data }: { data: AnalyticsView }) {
  const { totals: now, previous: before } = data;
  const fu = followUps(data);
  const bookings = data.bookings ?? { attended: 0, missed: 0 };
  const minutes = now.avg_consultation_minutes ?? 0;
  return (
    <section
      aria-label="The period at a glance"
      className="relative overflow-hidden rounded-lg border border-line bg-card shadow-highlight"
    >
      <span aria-hidden className="absolute inset-y-0 left-10 w-px bg-clay/50 max-md:hidden" />
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-6 pt-5 pb-4 md:pl-16">
        <h3 className="font-display text-xl text-ink-heading">The register</h3>
        <p className="text-xs text-ink-muted">
          Every mark is one visit, patient or booking. Changes compare with the previous 30 days.
        </p>
      </header>
      <dl className="px-6 md:pl-16">
        <Row
          label="Visits"
          value={now.visits}
          change={<Change now={now.visits} before={before.visits} kind="count" />}
          keys={
            <>
              <Key tone="primary">{now.visits - fu} first visits</Key>
              <Key tone="secondary">
                {fu} follow-ups ({percent(fu / now.visits)}%)
              </Key>
            </>
          }
        >
          <Tally tones={[...marks(now.visits - fu, "primary"), ...marks(fu, "secondary")]} />
        </Row>
        <Row
          label="Patients seen"
          value={now.patients}
          change={<Change now={now.patients} before={before.patients} kind="count" />}
          keys={
            <>
              <Key tone="primary">{now.new_patients} new to the clinic</Key>
              <Key tone="secondary">{now.patients - now.new_patients} returning</Key>
            </>
          }
        >
          <Tally
            tones={[
              ...marks(now.new_patients, "primary"),
              ...marks(now.patients - now.new_patients, "secondary"),
            ]}
          />
        </Row>
        <Row
          label="Missed bookings"
          value={`${percent(now.no_show_rate, 1)}%`}
          change={<Change now={now.no_show_rate * 100} before={before.no_show_rate * 100} kind="points" />}
          keys={
            <>
              <Key tone="primary">{bookings.attended} came</Key>
              <Key tone="missed">{bookings.missed} missed</Key>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Tally tones={marks(bookings.attended, "primary")} />
            <Missed count={bookings.missed} />
          </div>
        </Row>
        <Row
          label="Consultation"
          value={
            <>
              {minutes}
              <span className="ml-1 font-sans text-base text-ink-muted">min</span>
            </>
          }
          change={<Change now={minutes} before={before.avg_consultation_minutes ?? 0} kind="minutes" />}
          keys={
            <>
              <Key tone="slot">the {data.slot_minutes}-minute booking slot</Key>
              <Key tone="primary">average this period</Key>
              <span>dashed hand: previous period ({before.avg_consultation_minutes} min)</span>
            </>
          }
        >
          <div className="flex items-center gap-6">
            <Clock minutes={minutes} before={before.avg_consultation_minutes ?? 0} slot={data.slot_minutes} />
            <p className="max-w-xs text-sm leading-relaxed text-ink-body">
              {minutes <= data.slot_minutes
                ? `A consultation fits in its ${data.slot_minutes}-minute slot with ${(data.slot_minutes - minutes).toFixed(1)} minutes to spare.`
                : `A consultation runs ${(minutes - data.slot_minutes).toFixed(1)} minutes past its ${data.slot_minutes}-minute slot.`}
            </p>
          </div>
        </Row>
      </dl>
    </section>
  );
}
