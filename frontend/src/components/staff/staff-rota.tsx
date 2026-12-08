"use client";

/**
 * StaffRota: the Staff page as the clinic's week. A sentence on top says who there is and when no
 * doctor is in; below, one row per person with their shifts drawn on each day's opening hours (front
 * desk staff without set hours as dashed tracks, closed days hatched), and a "No doctor in" row in
 * clay. Pointing at a day reads it out; each row is a button that opens the person (StaffSheet).
 * The bars grow once from the left (off for reduced motion). Rows carry their week in words for
 * screen readers. Design record: docs/design/README.md ("Staff page", option A).
 */
import { useState } from "react";

import { Hatch } from "@/components/analytics/hatch";
import { initials } from "@/components/shell/user-menu";
import {
  DAY_NAMES,
  coverageSentence,
  doctorGaps,
  hasHours,
  rangeLabel,
  shiftsOn,
  teamSentence,
  weekSummary,
  type ClinicWeek,
  type Interval,
} from "@/lib/staff/rota";
import type { Staff } from "@/lib/staff/types";
import { cn } from "@/lib/utils";

export const staffName = (staff: Staff) =>
  staff.role === "DOCTOR" ? `Dr. ${staff.full_name}` : staff.full_name;
export const staffRoleLine = (staff: Staff) =>
  staff.doctor_profile?.specialization || (staff.role === "DOCTOR" ? "Doctor" : "Front desk");

function DayTrack({
  intervals,
  week,
  closed,
  tone,
  delay,
}: {
  intervals: Interval[];
  week: ClinicWeek;
  closed: boolean;
  tone: "shift" | "gap" | "none" | "faded";
  delay: number;
}) {
  const [open, close] = week.open;
  const at = (m: number) => ((Math.min(Math.max(m, open), close) - open) / Math.max(1, close - open)) * 100;
  if (closed)
    return (
      <span aria-hidden className="relative block h-3 overflow-hidden rounded-pill opacity-60">
        <Hatch />
      </span>
    );
  return (
    <span
      aria-hidden
      className={cn(
        "relative block h-3 overflow-hidden rounded-pill",
        tone === "none" ? "border border-dashed border-line-strong" : "bg-subtle",
      )}
    >
      {tone === "none"
        ? null
        : intervals.map(([a, b]) => (
            <span
              key={a}
              className={cn(
                "absolute inset-y-0 origin-left rounded-pill motion-safe:animate-grow-x",
                tone === "gap"
                  ? "bg-clay/70"
                  : tone === "faded"
                    ? "bg-line-strong"
                    : "bg-chart-1 dark:bg-chart-1/55",
              )}
              style={{ left: `${at(a)}%`, width: `${at(b) - at(a)}%`, animationDelay: `${delay}ms` }}
            />
          ))}
    </span>
  );
}

export function StaffRota({
  rows,
  everyone,
  week,
  showCoverage,
  onOpen,
}: {
  /** The people to draw (after search and filters). */
  rows: Staff[];
  /** All active staff, for the sentence and the "No doctor in" row (filters don't change coverage). */
  everyone: Staff[];
  week: ClinicWeek;
  showCoverage: boolean;
  onOpen: (staff: Staff) => void;
}) {
  const [readout, setReadout] = useState<string | null>(null);
  // On a phone the name column is just the avatar (the name stays for screen readers), so the week fits.
  const grid =
    "grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] items-center gap-x-1.5 sm:grid-cols-[13rem_repeat(7,minmax(0,1fr))] sm:gap-x-2";
  const read = (text: string) => ({
    onPointerEnter: () => setReadout(text),
    onPointerLeave: () => setReadout(null),
  });

  return (
    <div>
      {showCoverage ? (
        <p className="max-w-3xl font-display text-2xl leading-snug text-balance text-ink-heading">
          {teamSentence(everyone)}. {coverageSentence(everyone, week)}
        </p>
      ) : null}
      <p aria-hidden className="mt-2 min-h-5 text-sm text-ink-body">
        {readout ??
          `Open ${rangeLabel(week.open)}. Point at a day to read it, or choose a person to see more.`}
      </p>

      <div className="mt-5 overflow-x-auto">
        <div className="min-w-[19rem] lg:min-w-[44rem]">
          <div className={cn(grid, "pb-2 text-xs text-ink-muted")} aria-hidden>
            <span />
            {DAY_NAMES.map((day, d) => (
              <span key={day} className={cn("text-center", !week.days.includes(d) && "opacity-60")}>
                {day.slice(0, 3)}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-line-soft border-y border-line-soft">
            {rows.map((staff, row) => {
              const set = hasHours(staff);
              return (
                <li key={staff.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(staff)}
                    className={cn(
                      grid,
                      "w-full rounded-sm py-3 text-left transition-colors outline-none hover:bg-subtle focus-visible:shadow-[var(--focus-ring)]",
                      !staff.is_active && "opacity-60",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-3 pl-2">
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-pill text-sm font-medium",
                          staff.is_active ? "bg-accent-soft text-accent-text" : "bg-subtle text-ink-muted",
                        )}
                      >
                        {initials(staff.full_name)}
                      </span>
                      <span className="min-w-0 max-sm:sr-only">
                        <span className="block truncate text-sm font-medium text-ink-heading">
                          {staffName(staff)}
                        </span>
                        <span className="block truncate text-xs text-ink-muted">
                          {staffRoleLine(staff)}
                          {!staff.is_active
                            ? ", deactivated"
                            : staff.must_change_password
                              ? ", temporary password"
                              : set
                                ? ""
                                : ", no set hours"}
                        </span>
                      </span>
                      <span className="sr-only">. {weekSummary(staff, week)}.</span>
                    </span>
                    {DAY_NAMES.map((day, d) => {
                      const closed = !week.days.includes(d);
                      const mine = shiftsOn(staff, d);
                      return (
                        <span
                          key={day}
                          className="py-2"
                          {...read(
                            closed
                              ? `${day}: the clinic is closed.`
                              : !set
                                ? `${staffName(staff)} has no set hours; front desk staff work the opening hours.`
                                : mine.length
                                  ? `${staffName(staff)}, ${day}: ${mine.map(rangeLabel).join(" and ")}.`
                                  : `${staffName(staff)} is off on ${day}.`,
                          )}
                        >
                          <DayTrack
                            intervals={mine}
                            week={week}
                            closed={closed}
                            tone={!set ? "none" : staff.is_active ? "shift" : "faded"}
                            delay={row * 60 + d * 25}
                          />
                        </span>
                      );
                    })}
                  </button>
                </li>
              );
            })}
            {showCoverage ? (
              <li className={cn(grid, "py-3")}>
                <span className="pl-2 text-sm text-ink-body max-sm:text-[11px] max-sm:leading-tight">
                  No doctor in
                  <span className="block text-xs text-ink-muted max-sm:hidden">within opening hours</span>
                </span>
                {DAY_NAMES.map((day, d) => {
                  const closed = !week.days.includes(d);
                  const gaps = doctorGaps(everyone, week, d);
                  return (
                    <span
                      key={day}
                      className="py-2"
                      {...read(
                        closed
                          ? `${day}: the clinic is closed.`
                          : gaps.length
                            ? `${day}: no doctor in from ${gaps.map(rangeLabel).join(" and from ")}.`
                            : `${day}: a doctor is in all day.`,
                      )}
                    >
                      <DayTrack
                        intervals={gaps}
                        week={week}
                        closed={closed}
                        tone="gap"
                        delay={300 + d * 25}
                      />
                    </span>
                  );
                })}
              </li>
            ) : null}
          </ul>
          <p aria-hidden className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-pill bg-chart-1" /> On shift
            </span>
            {showCoverage ? (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-5 rounded-pill bg-clay/70" /> No doctor in
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-pill border border-dashed border-line-strong" /> No set hours
            </span>
            <span>Each bar runs from opening to closing time.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
