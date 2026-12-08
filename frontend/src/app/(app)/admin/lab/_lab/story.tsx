"use client";

/**
 * Demo 3, "Read the month": the dashboard as a short report in large type. Words brighten as you
 * scroll through each paragraph (the landing's ScrollRevealText idea, Skiper UI skiper31, by word
 * here). The figures in the text are live: each is underlined with a small picture beside it, and
 * hovering, focusing or tapping one opens its detail under the paragraph (a tube rack, a dot row, a
 * ranked list) with a layout animation. One idea per paragraph, nothing else on the page.
 * Reduced motion: every word is shown at once and details open without moving.
 */
import { AnimatePresence, motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState, type ReactNode } from "react";

import { Hatch } from "@/components/analytics/hatch";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import {
  DAYS,
  MONTH,
  NOW,
  STATE_LABEL,
  TODAY_DAY,
  clock,
  countStates,
  dayName,
  type TubeState,
} from "./sample";
import { Tube } from "./tube";

const today = countStates(TODAY_DAY.bookings);
const longestWait = Math.max(
  ...TODAY_DAY.bookings.filter((b) => b.state === "waiting").map((b) => b.waited ?? 0),
);
const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PLURAL = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const weekdayAverages = WEEKDAY_NAMES.map((_, weekday) => {
  const days = DAYS.filter((day) => day.weekday === weekday && day.open && !day.today);
  return days.length ? days.reduce((acc, day) => acc + day.seen, 0) / days.length : 0;
});
const ranked = weekdayAverages
  .map((value, weekday) => ({ value, weekday }))
  .sort((a, b) => b.value - a.value)
  .slice(0, 2)
  .map((row) => row.weekday);
const [busier, quieter] = [...MONTH.doctors].sort((a, b) => b.visits - a.visits);

/* ---------- small pictures shown when a figure opens ---------- */

function TodayRack({ highlight }: { highlight: TubeState[] }) {
  return (
    <div>
      <div className="flex h-24 items-end gap-1.5">
        {TODAY_DAY.bookings.map((booking, i) => (
          <span
            key={booking.id}
            className={cn(
              "flex h-full w-3.5 flex-col items-center gap-1 motion-safe:animate-[lab-rise_500ms_cubic-bezier(0.16,1,0.3,1)_both]",
              highlight.includes(booking.state) ? "opacity-100" : "opacity-25",
            )}
            style={{ animationDelay: `${i * 18}ms` }}
          >
            <Tube state={booking.state} className="w-full flex-1" />
          </span>
        ))}
      </div>
      <p className="mt-3 flex justify-between font-mono text-[11px] text-ink-muted">
        <span>9 am</span>
        <span className="text-clay-text">now, {clock(NOW)}</span>
        <span>8 pm</span>
      </p>
    </div>
  );
}

function MonthRack() {
  const max = Math.max(...DAYS.map((day) => day.seen));
  return (
    <div>
      <div className="flex h-28 items-end gap-1">
        {DAYS.map((day, i) => (
          <span
            key={day.date}
            title={`${dayName(day.date, "EEE d MMM")}: ${day.open ? `${day.seen} visits` : "closed"}`}
            className="relative h-full flex-1 motion-safe:animate-[lab-rise_500ms_cubic-bezier(0.16,1,0.3,1)_both]"
            style={{ animationDelay: `${i * 16}ms` }}
          >
            {day.open ? (
              <span
                className={cn(
                  "absolute inset-x-0 bottom-0 overflow-hidden rounded-pill border bg-card",
                  day.today ? "border-clay" : "border-line-strong",
                )}
                style={{ height: "100%" }}
              >
                <span
                  className={cn("absolute inset-x-0 bottom-0", day.today ? "bg-clay" : "bg-chart-1")}
                  style={{ height: `${(day.seen / max) * 100}%` }}
                />
              </span>
            ) : (
              <span className="absolute inset-0 overflow-hidden rounded-pill border border-dashed border-line-strong">
                <Hatch />
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="mt-3 flex justify-between font-mono text-[11px] text-ink-muted">
        <span>1 Nov</span>
        <span>
          Busiest: {dayName(MONTH.busiest.date, "EEE d")}, {MONTH.busiest.seen}
        </span>
        <span>30 Nov</span>
      </p>
    </div>
  );
}

function Compare({ rows, unit }: { rows: { label: string; value: number; mark?: number }[]; unit: string }) {
  const max = Math.max(...rows.map((row) => Math.max(row.value, row.mark ?? 0))) * 1.1;
  return (
    <ul className="space-y-3">
      {rows.map((row, i) => (
        <li key={row.label} className="grid grid-cols-[8rem_1fr_5rem] items-center gap-4 text-sm">
          <span className="text-ink-body">{row.label}</span>
          <span className="relative h-4 overflow-hidden rounded-pill border border-line-strong bg-card">
            <span
              className={cn(
                "absolute inset-y-0 left-0 origin-left rounded-pill motion-safe:animate-grow-x",
                i === 0 ? "bg-chart-1" : "bg-chart-4",
              )}
              style={{ width: `${(row.value / max) * 100}%`, animationDelay: `${i * 90}ms` }}
            />
            {row.mark ? (
              <span
                className="absolute inset-y-0 w-0.5 bg-clay"
                style={{ left: `${(row.mark / max) * 100}%` }}
              />
            ) : null}
          </span>
          <span className="text-right font-mono text-ink-heading">
            {row.value}
            <span className="text-ink-muted"> {unit}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Dots({ count, tone, max = 120 }: { count: number; tone: string; max?: number }) {
  return (
    <span className="flex flex-wrap gap-1">
      {Array.from({ length: Math.min(count, max) }, (_, i) => (
        <span
          key={i}
          className={cn("size-2.5 rounded-pill motion-safe:animate-cell-in", tone)}
          style={{ animationDelay: `${i * 6}ms` }}
        />
      ))}
    </span>
  );
}

function Ranked({ source }: { source: typeof MONTH.complaints }) {
  return (
    <ol className="space-y-2.5">
      {source.rows.map((row, i) => (
        <li
          key={row.label}
          className="grid grid-cols-[minmax(0,13rem)_1fr_2.5rem] items-center gap-4 text-sm"
        >
          <span className={cn("truncate", i === 0 ? "font-medium text-ink-heading" : "text-ink-body")}>
            {row.label}
          </span>
          <Dots count={row.count} tone={i === 0 ? "bg-chart-2" : "bg-chart-1"} />
          <span className="text-right font-mono text-ink-heading">{row.count}</span>
        </li>
      ))}
    </ol>
  );
}

function Ages() {
  return (
    <ul className="space-y-2.5">
      {MONTH.ages.map((band) => (
        <li key={band.band} className="grid grid-cols-[3.5rem_1fr_2.5rem] items-center gap-4 text-sm">
          <span className="font-mono text-xs text-ink-muted">{band.band}</span>
          <span className="flex flex-wrap gap-1">
            <Dots count={band.female} tone="bg-chart-2" />
            <Dots count={band.male} tone="bg-chart-1" />
            {band.other ? <Dots count={band.other} tone="border-2 border-ink-muted" /> : null}
          </span>
          <span className="text-right font-mono text-ink-heading">
            {band.female + band.male + band.other}
          </span>
        </li>
      ))}
      <li className="pt-1 text-xs text-ink-muted">
        Women in clay, men in pine, other as a ring. One dot per person.
      </li>
    </ul>
  );
}

/* ---------- the report ---------- */

interface Figure {
  id: string;
  text: string;
  detail: ReactNode;
  caption: string;
}

type Part = string | Figure;

interface Paragraph {
  label: string;
  parts: Part[];
}

const PARAGRAPHS: Paragraph[] = [
  {
    label: `Good morning, Anita. Today, ${clock(NOW)}`,
    parts: [
      "A busy Monday morning:",
      {
        id: "seen",
        text: `${today.seen} seen`,
        detail: <TodayRack highlight={["seen"]} />,
        caption: "Today's bookings in time order; the full tubes have been seen.",
      },
      "so far,",
      {
        id: "with",
        text: `${today.with} with a doctor`,
        detail: <TodayRack highlight={["with"]} />,
        caption: "One patient with each doctor right now.",
      },
      "and",
      {
        id: "waiting",
        text: `${today.waiting} waiting,`,
        detail: <TodayRack highlight={["waiting"]} />,
        caption: `${STATE_LABEL.waiting}: the longest for ${longestWait} minutes.`,
      },
      `the longest for ${longestWait} minutes.`,
      {
        id: "booked",
        text: `${today.booked} more`,
        detail: <TodayRack highlight={["booked"]} />,
        caption: "Still to come before closing at 8 pm.",
      },
      "are booked before 8 pm.",
    ],
  },
  {
    label: MONTH.label,
    parts: [
      `${MONTH.label} brought`,
      {
        id: "visits",
        text: `${MONTH.visits} visits,`,
        detail: <MonthRack />,
        caption: "One tube per day, filled to that day's visits; Sundays closed.",
      },
      {
        id: "more",
        text: `${MONTH.visits - MONTH.previousVisits} more`,
        detail: (
          <Compare
            unit="visits"
            rows={[
              { label: MONTH.label, value: MONTH.visits },
              { label: MONTH.previousLabel, value: MONTH.previousVisits },
            ]}
          />
        ),
        caption: "Completed visits, this month and last.",
      },
      `than ${MONTH.previousLabel}.`,
      {
        id: "weekdays",
        text: `${PLURAL[ranked[0]]} and ${PLURAL[ranked[1]]}`,
        detail: (
          <Compare
            unit="a day"
            rows={WEEKDAY_NAMES.slice(0, 6).map((name, weekday) => ({
              label: name,
              value: Math.round(weekdayAverages[weekday] * 10) / 10,
            }))}
          />
        ),
        caption: "Average visits on each opening day.",
      },
      "were the busiest, and only",
      {
        id: "missed",
        text: `${Math.round(MONTH.missedRate * 100)}% of bookings`,
        detail: (
          <div className="space-y-2">
            <Dots count={MONTH.missed} tone="border-2 border-dashed border-ink-muted" />
            <p className="text-sm text-ink-body">{MONTH.missed} missed bookings this month.</p>
          </div>
        ),
        caption: "Booked, not cancelled, and the patient didn't come.",
      },
      "were missed.",
    ],
  },
  {
    label: "Who came",
    parts: [
      "We saw",
      {
        id: "people",
        text: `${MONTH.patients} people;`,
        detail: (
          <div className="space-y-3">
            <Dots count={MONTH.firstTime} tone="bg-chart-2" max={400} />
            <Dots count={MONTH.returning} tone="bg-chart-1" max={400} />
          </div>
        ),
        caption: `${MONTH.firstTime} new to the clinic in clay, ${MONTH.returning} seen before in pine.`,
      },
      {
        id: "new",
        text: `${MONTH.firstTime} of them`,
        detail: <Dots count={MONTH.firstTime} tone="bg-chart-2" max={400} />,
        caption: "People whose first visit to the clinic was this month.",
      },
      "had never been to the clinic before. Most were",
      {
        id: "ages",
        text: "between 41 and 60,",
        detail: <Ages />,
        caption: "Everyone seen this month, by age band.",
      },
      "and slightly more were women.",
    ],
  },
  {
    label: "Why they came",
    parts: [
      {
        id: "fever",
        text: MONTH.complaints.rows[0].label,
        detail: <Ranked source={MONTH.complaints} />,
        caption: "Chief complaints, one dot per visit.",
      },
      "and",
      {
        id: "cough",
        text: MONTH.complaints.rows[1].label.toLowerCase(),
        detail: <Ranked source={MONTH.complaints} />,
        caption: "Chief complaints, one dot per visit.",
      },
      "brought in the most people, and",
      {
        id: "dx",
        text: MONTH.diagnoses.rows[0].label.toLowerCase(),
        detail: <Ranked source={MONTH.diagnoses} />,
        caption: "Diagnoses, one dot per visit.",
      },
      "was the most common diagnosis.",
    ],
  },
  {
    label: "The doctors",
    parts: [
      {
        id: "busier",
        text: busier.short,
        detail: (
          <Compare
            unit="visits"
            rows={MONTH.doctors.map((doctor) => ({ label: doctor.short, value: doctor.visits }))}
          />
        ),
        caption: "Completed visits this month.",
      },
      `saw ${busier.visits} visits in about ${Math.round(busier.avgConsult)} minutes each;`,
      {
        id: "quieter",
        text: quieter.short,
        detail: (
          <Compare
            unit="min"
            rows={MONTH.doctors.map((doctor) => ({
              label: doctor.short,
              value: doctor.avgConsult,
              mark: 15,
            }))}
          />
        ),
        caption: "Average consultation; the clay mark is the 15-minute slot.",
      },
      `${quieter.visits} in about ${Math.round(quieter.avgConsult)}, against a 15-minute slot.`,
    ],
  },
];

/* ---------- reveal and interaction ---------- */

function Word({
  children,
  progress,
  at,
  reduced,
}: {
  children: ReactNode;
  progress: MotionValue<number>;
  at: [number, number];
  reduced: boolean;
}) {
  const opacity = useTransform(progress, at, [0.16, 1]);
  return (
    <motion.span className="inline" style={{ opacity: reduced ? 1 : opacity }}>
      {children}
    </motion.span>
  );
}

function FigureWord({ figure, open, onOpen }: { figure: Figure; open: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onPointerEnter={(event) => event.pointerType === "mouse" && onOpen()}
      onFocus={onOpen}
      onClick={onOpen}
      className={cn(
        "relative inline cursor-pointer rounded-sm text-left underline decoration-1 underline-offset-[0.18em] transition-colors",
        open
          ? "text-ink-heading decoration-clay"
          : "text-ink-heading decoration-line-strong hover:decoration-clay",
      )}
    >
      {figure.text}
    </button>
  );
}

function ParagraphBlock({ paragraph }: { paragraph: Paragraph }) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "start 0.3"] });
  const [open, setOpen] = useState<string | null>(null);
  const units = paragraph.parts.flatMap<Part>((part) =>
    typeof part === "string" ? part.split(" ") : [part],
  );
  const figure = paragraph.parts.find((part): part is Figure => typeof part !== "string" && part.id === open);

  return (
    <section ref={ref} className="grid gap-6 py-16 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-12 lg:py-24">
      <p className="text-sm text-ink-muted lg:pt-4">{paragraph.label}</p>
      <div>
        <p className="max-w-[30ch] font-display text-[2rem] leading-[1.22] text-ink-body sm:text-[2.75rem]">
          {units.map((unit, i) => {
            const at: [number, number] = [i / units.length, Math.min(1, (i + 2) / units.length)];
            return (
              <Word key={i} progress={scrollYProgress} at={at} reduced={reduced}>
                {typeof unit === "string" ? (
                  unit
                ) : (
                  <FigureWord figure={unit} open={open === unit.id} onOpen={() => setOpen(unit.id)} />
                )}{" "}
              </Word>
            );
          })}
        </p>
        <AnimatePresence initial={false} mode="wait">
          {figure ? (
            <motion.div
              key={figure.id}
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={reduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-8 max-w-2xl border-l-2 border-clay pl-6">
                {figure.detail}
                <p className="mt-3 text-sm text-ink-muted">{figure.caption}</p>
              </div>
            </motion.div>
          ) : (
            <motion.p
              key="hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-8 text-sm text-ink-muted"
            >
              Point at an underlined figure to see it.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

export function Story() {
  return (
    <div className="divide-y divide-line-soft">
      {PARAGRAPHS.map((paragraph) => (
        <ParagraphBlock key={paragraph.label} paragraph={paragraph} />
      ))}
    </div>
  );
}
