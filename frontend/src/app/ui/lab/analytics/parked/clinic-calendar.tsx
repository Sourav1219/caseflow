"use client";

/**
 * ClinicCalendar: completed visits per day as a diary page instead of a line chart. Weeks run across,
 * weekdays down; each day is a square whose fill deepens with the number of visits (one hue, five steps
 * from the theme's --heat-N steps, sage to pine; dark mode tops out below the pale pine), closed days are hatched, today is ringed. The column
 * on the right is the weekday rhythm (average visits on that weekday's open days), on the same rows as
 * the calendar, and the facts list names the busiest day. Hover shows a day's split; screen readers get
 * the same numbers as a table. Squares fade in once, column by column (skipped for reduced motion).
 */
import { addDays, format, getISODay, parseISO } from "date-fns";
import { useMemo, useRef, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";

import { Hatch } from "@/components/analytics/hatch";
import type { DayCount } from "@/components/analytics/view";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Steps 1–4 use the theme's --heat-N fills and --heat-ink-N text; step 0 is the plain chip fill. */
const STEPS = [0, 1, 2, 3, 4];

const stepStyle = (step: number): CSSProperties | undefined =>
  step === 0 ? undefined : { background: `var(--heat-${step})`, color: `var(--heat-ink-${step})` };

interface Cell {
  date: string;
  day: DayCount | null;
  inRange: boolean;
  open: boolean;
  step: number;
  column: number;
  row: number;
}

export function ClinicCalendar({
  days,
  openWeekdays,
  today,
}: {
  days: DayCount[];
  /** 0 = Monday … 6 = Sunday. */
  openWeekdays: number[];
  today: string;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ cell: Cell; x: number; y: number } | null>(null);

  const model = useMemo(() => {
    const byDate = new Map(days.map((day) => [day.date, day]));
    const first = parseISO(days[0].date);
    const last = parseISO(days[days.length - 1].date);
    const start = addDays(first, -(getISODay(first) - 1));
    const max = Math.max(1, ...days.map((day) => day.visits));
    const cells: Cell[] = [];
    const months: { column: number; label: string }[] = [];
    for (let date = start, index = 0; date <= last; date = addDays(date, 1), index += 1) {
      const iso = format(date, "yyyy-MM-dd");
      const row = getISODay(date) - 1;
      const column = Math.floor(index / 7);
      const day = byDate.get(iso) ?? null;
      const open = openWeekdays.includes(row);
      const visits = day?.visits ?? 0;
      if (day && (months.length === 0 || date.getDate() === 1)) {
        if (months.at(-1)?.column !== column) months.push({ column, label: format(date, "MMM") });
      }
      cells.push({
        date: iso,
        day,
        inRange: day !== null,
        open,
        step: visits === 0 ? 0 : Math.max(1, Math.ceil((visits / max) * 4)),
        column,
        row,
      });
    }
    const columns = Math.floor((cells.length - 1) / 7) + 1;

    const rhythm = WEEKDAYS.map((_, row) => {
      const open = openWeekdays.includes(row);
      const own = days.filter((day) => getISODay(parseISO(day.date)) - 1 === row);
      const total = own.reduce((sum, day) => sum + day.visits, 0);
      return { open, average: open && own.length ? total / own.length : 0 };
    });
    const topAverage = Math.max(0.1, ...rhythm.map((entry) => entry.average));

    const openDays = days.filter((day) => openWeekdays.includes(getISODay(parseISO(day.date)) - 1));
    const busiest = days.reduce((best, day) => (day.visits > best.visits ? day : best), days[0]);
    const busiestWeekday = rhythm.reduce(
      (best, entry, row) => (entry.average > rhythm[best].average ? row : best),
      0,
    );
    const total = days.reduce((sum, day) => sum + day.visits, 0);
    return {
      cells,
      columns,
      months,
      rhythm,
      topAverage,
      facts: {
        busiest,
        busiestWeekday,
        openDays: openDays.length,
        perOpenDay: openDays.length ? total / openDays.length : 0,
        quiet: openDays.filter((day) => day.visits === 0).length,
      },
    };
  }, [days, openWeekdays]);

  const large = model.columns <= 8;
  const show = (cell: Cell, target: HTMLElement) => {
    const box = wrapper.current?.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (!box) return;
    setHover({ cell, x: rect.left - box.left + rect.width / 2, y: rect.top - box.top });
  };

  return (
    <div className="flex flex-wrap gap-x-10 gap-y-6">
      <div
        ref={wrapper}
        className="relative max-w-full min-w-0 overflow-x-auto pb-1 max-sm:w-full"
        onPointerLeave={() => setHover(null)}
      >
        <div
          aria-hidden
          className="grid [grid-template-columns:2rem_repeat(var(--weeks),minmax(0,var(--cell)))] items-center gap-1 sm:[grid-template-columns:2.5rem_repeat(var(--weeks),var(--cell))_1.5rem_minmax(9rem,12rem)] sm:gap-1.5"
          style={
            {
              "--weeks": model.columns,
              "--cell": large ? "4.25rem" : "minmax(1.75rem, 3rem)",
            } as CSSProperties
          }
        >
          {/* Month labels and the rhythm heading */}
          <span />
          {Array.from({ length: model.columns }, (_, column) => (
            <span key={column} className="pb-1 text-xs text-ink-muted">
              {model.months.find((month) => month.column === column)?.label ?? ""}
            </span>
          ))}
          <span className="max-sm:hidden" />
          <span className="pb-1 text-xs text-ink-muted max-sm:hidden">Average a day</span>

          {WEEKDAYS.map((weekday, row) => (
            <div key={weekday} className="contents">
              <span className="text-xs text-ink-muted">{weekday}</span>
              {Array.from({ length: model.columns }, (_, column) => model.cells[column * 7 + row]).map(
                (cell, column) => {
                  if (!cell?.inRange) return <span key={`empty-${column}`} />;
                  const isToday = cell.date === today;
                  return (
                    <span
                      key={cell.date}
                      onPointerEnter={(event) => show(cell, event.currentTarget)}
                      style={{
                        ...stepStyle(cell.open ? cell.step : 0),
                        animationDelay: `${cell.column * 45 + row * 18}ms`,
                      }}
                      className={cn(
                        "relative flex aspect-square flex-col justify-between overflow-hidden rounded-sm p-1 transition-shadow motion-safe:animate-cell-in sm:p-1.5",
                        cell.open
                          ? cell.step === 0
                            ? "bg-subtle"
                            : ""
                          : "bg-card ring-1 ring-line ring-inset",
                        isToday && "outline-2 outline-offset-2 outline-ink-heading",
                        hover?.cell.date === cell.date && "ring-2 ring-ink-heading ring-inset",
                      )}
                    >
                      {!cell.open ? <Hatch /> : null}
                      <span
                        className={cn(
                          "relative font-mono text-[10px] leading-none",
                          cell.step === 0 ? "text-ink-muted" : "opacity-75",
                          large ? "max-sm:hidden" : "sr-only",
                        )}
                      >
                        {parseISO(cell.date).getDate()}
                      </span>
                      {large && cell.open && (cell.day?.visits ?? 0) > 0 ? (
                        <span
                          className={cn("relative self-end font-display text-base leading-none sm:text-xl")}
                          style={{ color: `var(--heat-ink-${cell.step})` }}
                        >
                          {cell.day?.visits}
                        </span>
                      ) : null}
                    </span>
                  );
                },
              )}
              <span className="max-sm:hidden" />
              {model.rhythm[row].open ? (
                <span className="flex items-center gap-2.5 max-sm:hidden">
                  <span className="h-2 flex-1 rounded-pill bg-subtle">
                    <span
                      className="block h-full rounded-pill bg-chart-1"
                      style={{ width: `${(model.rhythm[row].average / model.topAverage) * 100}%` }}
                    />
                  </span>
                  <span className="w-7 text-right font-mono text-xs text-ink-body tabular-nums">
                    {model.rhythm[row].average.toFixed(1)}
                  </span>
                </span>
              ) : (
                <span className="text-xs text-ink-muted max-sm:hidden">Closed</span>
              )}
            </div>
          ))}
        </div>

        {/* Legend */}
        <div
          aria-hidden
          className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted sm:pl-[2.875rem]"
        >
          <span className="flex items-center gap-1.5">
            Fewer
            {STEPS.map((step) => (
              <span
                key={step}
                className={cn("size-3.5 rounded-[4px]", step === 0 && "bg-subtle")}
                style={stepStyle(step)}
              />
            ))}
            More
          </span>
          <span className="flex items-center gap-1.5">
            <span className="relative size-3.5 overflow-hidden rounded-[4px] ring-1 ring-line ring-inset">
              <Hatch />
            </span>
            Closed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3.5 rounded-[4px] bg-subtle outline-2 outline-offset-1 outline-ink-heading" />
            Today
          </span>
        </div>

        {hover ? (
          <div
            role="presentation"
            className="pointer-events-none absolute z-10 w-max -translate-x-1/2 -translate-y-full rounded-sm bg-inverse px-3 py-2 text-xs text-on-inverse-body shadow-card"
            style={{ left: hover.x, top: hover.y - 8 }}
          >
            <p className="font-medium text-on-inverse">{format(parseISO(hover.cell.date), "EEE d MMM")}</p>
            {!hover.cell.open ? (
              <p>Clinic closed</p>
            ) : hover.cell.day && hover.cell.day.visits > 0 ? (
              <p>
                {hover.cell.day.visits} visit{hover.cell.day.visits === 1 ? "" : "s"}: {hover.cell.day.new}{" "}
                new, {hover.cell.day.follow_up} follow-up
              </p>
            ) : (
              <p>No completed visits</p>
            )}
          </div>
        ) : null}
      </div>

      <dl className="grid w-full content-start gap-5 border-line max-xl:border-t max-xl:pt-5 sm:grid-cols-3 xl:w-auto xl:min-w-52 xl:flex-1 xl:grid-cols-1 xl:border-l xl:pl-8">
        <div>
          <dt className="text-xs text-ink-muted">Busiest day</dt>
          <dd className="mt-1 font-display text-2xl leading-tight text-ink-heading">
            {format(parseISO(model.facts.busiest.date), "EEE d MMM")}
          </dd>
          <dd className="text-sm text-ink-body">{model.facts.busiest.visits} visits</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Busiest weekday</dt>
          <dd className="mt-1 font-display text-2xl leading-tight text-ink-heading">
            {WEEKDAY_NAMES[model.facts.busiestWeekday]}
          </dd>
          <dd className="text-sm text-ink-body">
            {model.rhythm[model.facts.busiestWeekday].average.toFixed(1)} visits on average
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Open days</dt>
          <dd className="mt-1 font-display text-2xl leading-tight text-ink-heading">
            {model.facts.openDays} of {days.length}
          </dd>
          <dd className="text-sm text-ink-body">
            {model.facts.perOpenDay.toFixed(1)} visits a day
            {model.facts.quiet ? `, ${model.facts.quiet} without any` : ""}
          </dd>
        </div>
      </dl>

      <div className="sr-only">
        <table>
          <caption>Completed visits per day</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Visits</th>
              <th scope="col">New</th>
              <th scope="col">Follow-up</th>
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
