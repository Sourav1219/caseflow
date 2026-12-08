/** VisitFacts: the short facts list beside a visits-per-day picture (busiest day, weekday, open days). */
import { format, getISODay, parseISO } from "date-fns";

import { cn } from "@/lib/utils";

import type { DayCount } from "./view";

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "1 visit", "3 visits". */
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** An average number of visits: "1.4 visits", "1.0 visit", or "under 0.1 visits" rather than "0.0". */
function rate(value: number): string {
  if (value > 0 && value < 0.05) return "under 0.1 visits";
  const shown = value.toFixed(1);
  return `${shown} visit${shown === "1.0" ? "" : "s"}`;
}

export function dayFacts(days: DayCount[], openWeekdays: number[]) {
  const weekdayOf = (day: DayCount) => getISODay(parseISO(day.date)) - 1;
  const open = days.filter((day) => openWeekdays.includes(weekdayOf(day)));
  const total = days.reduce((sum, day) => sum + day.visits, 0);
  const busiest = days.reduce((best, day) => (day.visits > best.visits ? day : best), days[0]);
  const averages = WEEKDAY_NAMES.map((_, weekday) => {
    const own = open.filter((day) => weekdayOf(day) === weekday);
    return own.length ? own.reduce((sum, day) => sum + day.visits, 0) / own.length : 0;
  });
  const busiestWeekday = averages.reduce(
    (best, value, weekday) => (value > averages[best] ? weekday : best),
    0,
  );
  return {
    total,
    busiest,
    busiestWeekday: { name: WEEKDAY_NAMES[busiestWeekday], average: averages[busiestWeekday] },
    openDays: open.length,
    perOpenDay: open.length ? total / open.length : 0,
    quiet: open.filter((day) => day.visits === 0).length,
  };
}

export function VisitFacts({
  days,
  openWeekdays,
  className,
}: {
  days: DayCount[];
  openWeekdays: number[];
  className?: string;
}) {
  const facts = dayFacts(days, openWeekdays);
  const items = [
    {
      label: "Busiest day",
      value: format(parseISO(facts.busiest.date), "EEE d MMM"),
      note: plural(facts.busiest.visits, "visit"),
    },
    {
      label: "Busiest weekday",
      value: facts.busiestWeekday.name,
      note: `${rate(facts.busiestWeekday.average)} on average`,
    },
    {
      label: "Open days",
      value: `${facts.openDays} of ${days.length}`,
      note: `${rate(facts.perOpenDay)} a day${facts.quiet ? `, ${facts.quiet} without any` : ""}`,
    },
  ];
  return (
    <dl className={cn("grid content-start gap-5", className)}>
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs text-ink-muted">{item.label}</dt>
          <dd className="mt-1 font-display text-2xl leading-tight text-ink-heading">{item.value}</dd>
          <dd className="text-sm text-ink-body">{item.note}</dd>
        </div>
      ))}
    </dl>
  );
}
