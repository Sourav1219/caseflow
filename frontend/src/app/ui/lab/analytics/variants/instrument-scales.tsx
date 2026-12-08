"use client";

/**
 * Option C, "Instrument scales": each figure read off a scale, like a weighing scale or a measuring
 * tape (tick ruler and notch pointer adapted from Watermelon UI's fractional-picker). A solid pine
 * needle stands at this period's value, a hollow one at the previous period's, joined by a bracket so
 * the change is a distance you can see; shaded zones mark what matters (the booking slot, the
 * missed-bookings target). Needles slide in from zero once (skipped for reduced motion).
 */
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { AnalyticsView } from "@/components/analytics/view";
import { cn } from "@/lib/utils";

import { changeText, followUps, percent, type ChangeKind } from "./shared";

interface ScaleProps {
  max: number;
  value: number;
  previous: number;
  major: number;
  minor: number;
  format?: (value: number) => string;
  zone?: { to: number; label: string };
  delay?: number;
}

function Scale({ max, value, previous, major, minor, format = String, zone, delay = 0 }: ScaleProps) {
  const at = (v: number) => `${(Math.min(Math.max(v, 0), max) / max) * 100}%`;
  const ticks = Array.from({ length: Math.round(max / minor) + 1 }, (_, index) => index * minor);
  const low = Math.min(value, previous);
  const high = Math.max(value, previous);
  return (
    <div aria-hidden className="relative mt-6 h-16 select-none">
      {zone ? (
        <span
          className="absolute top-3 bottom-6 left-0 rounded-[4px]"
          style={{ width: at(zone.to), background: "var(--heat-2)" }}
        >
          <span className="absolute -top-4.5 left-0 text-[10px] whitespace-nowrap text-ink-muted">
            {zone.label}
          </span>
        </span>
      ) : null}
      {/* bracket between previous and now */}
      <span
        className="absolute top-0 h-1.5 border-x border-t border-ink-muted/60"
        style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }}
      />
      {ticks.map((tick) => {
        const isMajor = Math.abs(tick % major) < 1e-9;
        return (
          <span key={tick} className="absolute bottom-6 -translate-x-1/2" style={{ left: at(tick) }}>
            <span className={cn("block w-px", isMajor ? "h-4 bg-ink-muted" : "h-2 bg-line-strong")} />
            {isMajor ? (
              <span className="absolute top-5 left-1/2 -translate-x-1/2 font-mono text-[10px] text-ink-muted">
                {format(tick)}
              </span>
            ) : null}
          </span>
        );
      })}
      {/* previous: hollow needle */}
      <span
        className="absolute top-2 bottom-6 w-1.5 -translate-x-1/2 rounded-pill border-[1.5px] border-ink-muted bg-card"
        style={{ left: at(previous) }}
      />
      {/* now: solid needle with a notch head */}
      <span
        className="absolute top-0.5 bottom-5 flex w-3 -translate-x-1/2 flex-col items-center motion-safe:animate-[cf-needle_900ms_cubic-bezier(0.16,1,0.3,1)_both]"
        style={{ left: at(value), animationDelay: `${delay}ms` }}
      >
        <span className="h-2 w-3 bg-chart-1 [clip-path:polygon(0_0,100%_0,75%_100%,25%_100%)]" />
        <span className="w-1 flex-1 rounded-b-pill bg-chart-1" />
      </span>
    </div>
  );
}

function Change({ now, before, kind }: { now: number; before: number; kind: ChangeKind }) {
  const { direction, text } = changeText(now - before, kind);
  const Icon = direction === "same" ? MinusIcon : direction === "up" ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <p className="flex items-center gap-1 text-xs text-ink-muted">
      <Icon className="size-3.5" aria-hidden />
      {text}
    </p>
  );
}

function Cell({
  label,
  value,
  change,
  children,
}: {
  label: string;
  value: ReactNode;
  change: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-card px-6 pt-5 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <dt className="text-sm text-ink-muted">{label}</dt>
          <dd className="mt-1 font-display text-[2.5rem] leading-none tracking-tight text-ink-heading">
            {value}
          </dd>
        </div>
        <dd className="pt-1">{change}</dd>
      </div>
      <dd>{children}</dd>
    </div>
  );
}

/** A tidy scale above the larger of two counts: at most six labelled steps of 5, 10, 20, 25, 50 or 100. */
function niceScale(a: number, b: number) {
  const top = Math.max(a, b, 1) * 1.15;
  const major = [5, 10, 20, 25, 50, 100, 200, 250, 500].find((step) => top / step <= 6) ?? 1000;
  return { max: Math.ceil(top / major) * major, major, minor: major / (major % 4 === 0 ? 4 : 5) };
}

export function InstrumentScales({ data }: { data: AnalyticsView }) {
  const { totals: now, previous: before } = data;
  const fu = followUps(data);
  const pct = (v: number) => `${v}%`;
  const visitsScale = niceScale(now.visits, before.visits);
  const patientsScale = niceScale(now.patients, before.patients);
  const newScale = niceScale(now.new_patients, before.new_patients);
  return (
    <section
      aria-label="The period at a glance"
      className="overflow-hidden rounded-lg border border-line bg-card shadow-highlight"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-6 pt-5 pb-4">
        <h3 className="font-display text-xl text-ink-heading">Readings</h3>
        <p className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-1 rounded-pill bg-chart-1" /> this period
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-1.5 rounded-pill border-[1.5px] border-ink-muted" /> previous 30 days
          </span>
        </p>
      </header>
      <dl className="grid grid-cols-1 gap-px bg-line md:grid-cols-2 xl:grid-cols-3">
        <Cell
          label="Visits"
          value={now.visits}
          change={<Change now={now.visits} before={before.visits} kind="count" />}
        >
          <Scale {...visitsScale} value={now.visits} previous={before.visits} />
        </Cell>
        <Cell
          label="Patients seen"
          value={now.patients}
          change={<Change now={now.patients} before={before.patients} kind="count" />}
        >
          <Scale {...patientsScale} value={now.patients} previous={before.patients} delay={60} />
        </Cell>
        <Cell
          label="New patients"
          value={now.new_patients}
          change={<Change now={now.new_patients} before={before.new_patients} kind="count" />}
        >
          <Scale {...newScale} value={now.new_patients} previous={before.new_patients} delay={120} />
        </Cell>
        <Cell
          label="Follow-ups"
          value={`${percent(fu / now.visits)}%`}
          change={<Change now={(fu / now.visits) * 100} before={before.follow_up_rate * 100} kind="points" />}
        >
          <Scale
            max={100}
            value={(fu / now.visits) * 100}
            previous={before.follow_up_rate * 100}
            major={25}
            minor={5}
            format={pct}
            delay={180}
          />
        </Cell>
        <Cell
          label="Missed bookings"
          value={`${percent(now.no_show_rate, 1)}%`}
          change={<Change now={now.no_show_rate * 100} before={before.no_show_rate * 100} kind="points" />}
        >
          <Scale
            max={20}
            value={now.no_show_rate * 100}
            previous={before.no_show_rate * 100}
            major={5}
            minor={1}
            format={pct}
            zone={{ to: 10, label: "Under 10% is good" }}
            delay={240}
          />
        </Cell>
        <Cell
          label="Consultation"
          value={
            <>
              {now.avg_consultation_minutes ?? "–"}
              <span className="ml-1 font-sans text-base text-ink-muted">min</span>
            </>
          }
          change={
            <Change
              now={now.avg_consultation_minutes ?? 0}
              before={before.avg_consultation_minutes ?? 0}
              kind="minutes"
            />
          }
        >
          <Scale
            max={30}
            value={now.avg_consultation_minutes ?? 0}
            previous={before.avg_consultation_minutes ?? 0}
            major={5}
            minor={1}
            format={(v) => `${v}′`}
            zone={{ to: data.slot_minutes, label: `${data.slot_minutes}-minute slot` }}
            delay={300}
          />
        </Cell>
      </dl>
    </section>
  );
}
