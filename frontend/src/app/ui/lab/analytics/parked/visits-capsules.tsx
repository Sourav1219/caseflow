"use client";

/**
 * VisitsCapsules: visits per day as stacks of capsules, one capsule per completed visit (a unit
 * chart, honest at a small clinic's scale): first visits in --chart-1 at the bottom, follow-ups in
 * --chart-2 on top. Closed days show a hatched gap, an open day with no visits an empty outline
 * capsule, today a soft column behind its stack; weeks are ruled off at each Monday. Hover a day for
 * its split; screen readers get a table. Capsules settle in once, day by day (off for reduced motion).
 */
import { format, getISODay, parseISO } from "date-fns";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { Hatch } from "@/components/analytics/hatch";

import type { DayCount } from "@/components/analytics/view";

export function VisitsCapsules({
  days,
  openWeekdays,
  today,
}: {
  days: DayCount[];
  openWeekdays: number[];
  today: string;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ day: DayCount; open: boolean; x: number; y: number } | null>(null);
  const max = Math.max(1, ...days.map((day) => day.visits));
  const dense = days.length > 45;

  return (
    <div>
      <div ref={wrapper} className="relative" onPointerLeave={() => setHover(null)}>
        <div
          aria-hidden
          className="flex items-stretch gap-[3px]"
          style={{ height: `${Math.max(max, 5) * 29 + 40}px` }}
        >
          {days.map((day, index) => {
            const date = parseISO(day.date);
            const weekday = getISODay(date) - 1;
            const open = openWeekdays.includes(weekday);
            const monday = weekday === 0 && index > 0;
            const isToday = day.date === today;
            return (
              <div
                key={day.date}
                onPointerEnter={(event) => {
                  const box = wrapper.current?.getBoundingClientRect();
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (box)
                    setHover({ day, open, x: rect.left - box.left + rect.width / 2, y: rect.top - box.top });
                }}
                className={cn(
                  "relative flex min-w-0 flex-1 flex-col items-center justify-end gap-[3px] rounded-sm px-px pb-7",
                  monday && "border-l border-line pl-[3px]",
                  isToday && "bg-subtle",
                  hover?.day.date === day.date && "bg-subtle",
                )}
              >
                {!open ? (
                  <span className="relative h-[26px] w-full max-w-3.5 overflow-hidden rounded-pill ring-1 ring-line-strong ring-inset">
                    <Hatch gap={5} />
                  </span>
                ) : day.visits === 0 ? (
                  <span className="h-[26px] w-full max-w-3.5 rounded-pill border border-dashed border-line-strong" />
                ) : (
                  <>
                    {Array.from({ length: day.visits }, (_, n) => {
                      const followUp = n >= day.new;
                      return (
                        <span
                          key={n}
                          className={cn(
                            "h-[26px] w-full max-w-3.5 shrink-0 rounded-pill motion-safe:animate-cell-in",
                            followUp ? "bg-chart-2" : "bg-chart-1",
                          )}
                          style={{ order: -n, animationDelay: `${index * 28 + n * 40}ms` }}
                        />
                      );
                    })}
                  </>
                )}
                <span
                  className={cn(
                    "absolute bottom-0 font-mono text-[10px] leading-6 text-ink-muted",
                    isToday && "font-semibold text-ink-heading",
                    dense && !monday && !isToday && "invisible",
                  )}
                >
                  {date.getDate()}
                </span>
              </div>
            );
          })}
        </div>

        {hover ? (
          <div
            role="presentation"
            className="pointer-events-none absolute z-10 w-max -translate-x-1/2 -translate-y-full rounded-sm bg-inverse px-3 py-2 text-xs text-on-inverse-body shadow-card"
            style={{ left: hover.x, top: hover.y + 4 }}
          >
            <p className="font-medium text-on-inverse">{format(parseISO(hover.day.date), "EEE d MMM")}</p>
            {!hover.open ? (
              <p>Clinic closed</p>
            ) : hover.day.visits ? (
              <p>
                {hover.day.visits} visit{hover.day.visits === 1 ? "" : "s"}: {hover.day.new} first,{" "}
                {hover.day.follow_up} follow-up
              </p>
            ) : (
              <p>No completed visits</p>
            )}
          </div>
        ) : null}
      </div>

      <div aria-hidden className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-2 rounded-pill bg-chart-1" /> First visit
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-2 rounded-pill bg-chart-2" /> Follow-up
        </span>
        <span className="flex items-center gap-1.5">
          <span className="relative h-4 w-2 overflow-hidden rounded-pill ring-1 ring-line-strong ring-inset">
            <Hatch gap={4} />
          </span>
          Closed
        </span>
        <span>Each capsule is one completed visit</span>
      </div>

      <div className="sr-only">
        <table>
          <caption>Completed visits per day</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">First visits</th>
              <th scope="col">Follow-ups</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{format(parseISO(day.date), "EEEE d MMMM")}</th>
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
