"use client";

/**
 * KpiLedger: the period's six headline figures in one ruled card (not six identical boxes). Each cell
 * has its number (counting up once), the change against the previous period of the same length with an
 * arrow and a word for direction (never colour alone), and one small picture that fits the figure: a
 * daily sparkline for counts, a split bar for shares, a slot bar for consultation length. A change with
 * nothing to compare against (no visits or consultations in the previous period) says so instead.
 */
import { getISODay, parseISO } from "date-fns";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { AnimatedNumber } from "@/components/fx/animated-number";
import { cn } from "@/lib/utils";

import { Sparkline } from "./sparkline";
import type { AnalyticsView } from "./view";

type Tone = "good" | "bad" | "neutral";

/** Words for an increase and a decrease, by kind of figure. */
const WORDS = {
  count: ["more", "fewer"],
  points: ["higher", "lower"],
  minutes: ["longer", "shorter"],
} as const;

function Delta({
  change,
  unit,
  better,
  kind = "count",
}: {
  /** null when the previous period has nothing to compare with. */
  change: number | null;
  unit: string;
  better: "up" | "down" | null;
  kind?: keyof typeof WORDS;
}) {
  if (change === null) {
    return (
      <p className="mt-2 flex items-center gap-1 text-xs text-ink-muted">
        <MinusIcon className="size-3.5 shrink-0" aria-hidden />
        <span>Nothing to compare with</span>
      </p>
    );
  }
  const rounded = Math.round(change * 10) / 10;
  const direction = rounded === 0 ? "same" : rounded > 0 ? "up" : "down";
  const tone: Tone =
    direction === "same" || better === null ? "neutral" : direction === better ? "good" : "bad";
  const Icon = direction === "same" ? MinusIcon : direction === "up" ? ArrowUpRightIcon : ArrowDownRightIcon;
  const amount = Math.abs(rounded).toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return (
    <p
      className={cn(
        "mt-2 flex items-center gap-1 text-xs",
        tone === "good" && "text-status-active-text",
        tone === "bad" && "text-status-urgent-text",
        tone === "neutral" && "text-ink-muted",
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span>
        {direction === "same" ? "No change" : `${amount}${unit} ${WORDS[kind][direction === "up" ? 0 : 1]}`}
      </span>
    </p>
  );
}

function Cell({
  label,
  children,
  delta,
  picture,
  className,
}: {
  label: string;
  children: ReactNode;
  delta: ReactNode;
  picture?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col bg-card p-4 sm:p-5", className)}>
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mt-2 font-display text-[2rem] leading-none tracking-tight text-ink-heading sm:text-[2.5rem]">
        {children}
      </dd>
      <dd>{delta}</dd>
      <dd className="mt-auto pt-4">{picture}</dd>
    </div>
  );
}

/** Two-part share bar: `part` of `whole`, labelled underneath. */
function SplitBar({
  part,
  whole,
  partLabel,
  restLabel,
}: {
  part: number;
  whole: number;
  partLabel: string;
  restLabel: string;
}) {
  const share = whole ? part / whole : 0;
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-pill" aria-hidden>
        <span className="rounded-pill bg-chart-1" style={{ width: `${share * 100}%` }} />
        <span className="flex-1 rounded-pill bg-subtle" />
      </div>
      <p className="mt-1.5 flex justify-between text-[11px] text-ink-muted">
        <span>{partLabel}</span>
        <span>{restLabel}</span>
      </p>
    </div>
  );
}

/** Average consultation against the booking slot length, with a tick where the slot ends. */
function SlotBar({ minutes, slot }: { minutes: number | null; slot: number }) {
  const scale = slot * 1.5;
  const filled = minutes ? Math.min(minutes / scale, 1) : 0;
  return (
    <div>
      <div className="relative h-2 rounded-pill bg-subtle" aria-hidden>
        <span
          className="absolute inset-y-0 left-0 rounded-pill bg-chart-1"
          style={{ width: `${filled * 100}%` }}
        />
        <span
          className="absolute -inset-y-1 w-0.5 rounded-pill bg-ink-heading"
          style={{ left: `${(slot / scale) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-[11px] text-ink-muted">
        {minutes && minutes > slot ? "Longer than" : "Fits in"} a {slot}-minute slot
      </p>
    </div>
  );
}

export function KpiLedger({ data, comparedWith }: { data: AnalyticsView; comparedWith: string }) {
  const { totals: now, previous: before } = data;
  // Closed days are left out of the daily tallies, so the weekly closing day isn't a dip.
  const per_day = data.per_day.filter((day) =>
    data.open_weekdays.includes(getISODay(parseISO(day.date)) - 1),
  );
  const doctor = data.scope === "doctor";
  // Seen before this period (by this doctor, for a doctor); never the period's registrations, which
  // include patients who haven't been seen yet.
  const returning = now.patients - now.first_time_patients;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card shadow-highlight">
      <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-3 xl:grid-cols-6">
        <Cell
          label="Visits"
          delta={<Delta change={now.visits - before.visits} unit="" better="up" />}
          picture={<Sparkline values={per_day.map((day) => day.visits)} label="Visits per day" />}
        >
          <AnimatedNumber value={now.visits} />
        </Cell>
        <Cell
          label="Patients seen"
          delta={<Delta change={now.patients - before.patients} unit="" better="up" />}
          picture={
            <SplitBar
              part={now.first_time_patients}
              whole={now.patients}
              partLabel={`${now.first_time_patients} first time`}
              restLabel={`${returning} returning`}
            />
          }
        >
          <AnimatedNumber value={now.patients} />
        </Cell>
        <Cell
          label={doctor ? "New to you" : "Registered"}
          delta={<Delta change={now.new_patients - before.new_patients} unit="" better="up" />}
          picture={
            <Sparkline
              values={per_day.map((day) => day.new_patients)}
              label={doctor ? "Patients new to you per day" : "Patients registered per day"}
            />
          }
        >
          <AnimatedNumber value={now.new_patients} />
        </Cell>
        <Cell
          label="Follow-ups"
          delta={
            <Delta
              change={before.visits ? (now.follow_up_rate - before.follow_up_rate) * 100 : null}
              unit=" pts"
              better={null}
              kind="points"
            />
          }
          picture={
            <SplitBar
              part={Math.round(now.follow_up_rate * now.visits)}
              whole={now.visits}
              partLabel="Follow-up"
              restLabel="New visit"
            />
          }
        >
          <AnimatedNumber
            value={now.follow_up_rate}
            format={{ style: "percent", maximumFractionDigits: 0 }}
          />
        </Cell>
        <Cell
          label="Missed bookings"
          delta={
            <Delta
              change={(now.no_show_rate - before.no_show_rate) * 100}
              unit=" pts"
              better="down"
              kind="points"
            />
          }
          picture={
            <p className="text-[11px] leading-snug text-ink-muted">
              Share of booked patients who didn&apos;t come
            </p>
          }
        >
          <AnimatedNumber value={now.no_show_rate} format={{ style: "percent", maximumFractionDigits: 1 }} />
        </Cell>
        <Cell
          label="Consultation"
          delta={
            <Delta
              change={
                now.avg_consultation_minutes === null || before.avg_consultation_minutes === null
                  ? null
                  : now.avg_consultation_minutes - before.avg_consultation_minutes
              }
              unit=" min"
              better={null}
              kind="minutes"
            />
          }
          picture={<SlotBar minutes={now.avg_consultation_minutes} slot={data.slot_minutes} />}
        >
          {now.avg_consultation_minutes === null ? (
            "–"
          ) : (
            <>
              <AnimatedNumber value={now.avg_consultation_minutes} format={{ maximumFractionDigits: 1 }} />
              <span className="ml-1 font-sans text-base text-ink-muted">min</span>
            </>
          )}
        </Cell>
      </dl>
      <p className="border-t border-line px-5 py-2.5 text-xs text-ink-muted">{comparedWith}</p>
    </div>
  );
}
