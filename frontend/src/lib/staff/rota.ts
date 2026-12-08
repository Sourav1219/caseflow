/**
 * The clinic's week for the Staff page: shifts per weekday, when no doctor is in, and those facts in
 * plain English ("No doctor is in from 2 to 5 pm Monday to Friday, and from 1 to 5 pm on Saturday").
 * Times are minutes after midnight in clinic time; weekdays 0 = Monday … 6 = Sunday.
 */
import type { ClinicSettings } from "@/lib/patients/types";

import type { Staff } from "./types";

export type Interval = [number, number];

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "10:00:00" -> 600. */
export const toMinutes = (time: string | null | undefined) =>
  time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : 0;

/** 840 -> "2 pm", 870 -> "2:30 pm". */
export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 || h === 24 ? "am" : "pm"}`;
}

/** "2 to 5 pm", "9 am to 1 pm". */
export function rangeLabel([a, b]: Interval): string {
  const sameHalf = a < 720 === b <= 720;
  return sameHalf
    ? `${clockLabel(a).replace(/ (am|pm)$/, "")} to ${clockLabel(b)}`
    : `${clockLabel(a)} to ${clockLabel(b)}`;
}

/** A person's shifts on one weekday, in time order. */
export function shiftsOn(staff: Staff, weekday: number): Interval[] {
  return (staff.schedules ?? [])
    .filter((shift) => shift.weekday === weekday)
    .map((shift): Interval => [toMinutes(shift.start_time), toMinutes(shift.end_time)])
    .sort((a, b) => a[0] - b[0]);
}

export const hasHours = (staff: Staff) => (staff.schedules ?? []).length > 0;

function union(intervals: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of [...intervals].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Parts of the opening hours not covered (gaps under 15 minutes are ignored). */
function uncovered(covered: Interval[], open: Interval): Interval[] {
  const out: Interval[] = [];
  let at = open[0];
  for (const [a, b] of covered) {
    if (a > at) out.push([at, Math.min(a, open[1])]);
    at = Math.max(at, b);
  }
  if (at < open[1]) out.push([at, open[1]]);
  return out.filter(([a, b]) => b - a >= 15);
}

export interface ClinicWeek {
  open: Interval;
  /** Opening weekdays. */
  days: number[];
}

export function clinicWeek(settings: ClinicSettings): ClinicWeek {
  return {
    open: [toMinutes(settings.open_time), toMinutes(settings.close_time)],
    days: (settings.working_days ?? []) as number[],
  };
}

/** When no active doctor is in, per weekday (empty for closed days). */
export function doctorGaps(staff: Staff[], week: ClinicWeek, weekday: number): Interval[] {
  if (!week.days.includes(weekday)) return [];
  const doctors = staff.filter((s) => s.is_active && s.role === "DOCTOR");
  return uncovered(union(doctors.flatMap((s) => shiftsOn(s, weekday))), week.open);
}

/** "Monday to Friday", "Saturday", "Monday and Wednesday", "every opening day". */
export function dayList(days: number[], openDays: number[], everyDay = true): string {
  if (everyDay && days.length === openDays.length && openDays.length > 1) return "every opening day";
  const runs: number[][] = [];
  for (const d of days) {
    const last = runs[runs.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d);
    else runs.push([d]);
  }
  const words = runs.map((run) =>
    run.length >= 3
      ? `${DAY_NAMES[run[0]]} to ${DAY_NAMES[run[run.length - 1]]}`
      : run.map((d) => DAY_NAMES[d]).join(" and "),
  );
  return words.length > 1
    ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
    : (words[0] ?? "");
}

/** Group weekdays that share the same value of `describe` (skipping empty ones), in week order. */
function grouped(days: number[], describe: (weekday: number) => string): [string, number[]][] {
  const groups = new Map<string, number[]>();
  for (const d of days) {
    const key = describe(d);
    if (key) groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  return [...groups.entries()];
}

const joinParts = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}` : (parts[0] ?? "");

/** "No doctor is in from 2 to 5 pm Monday to Friday, and from 1 to 5 pm on Saturday." */
export function coverageSentence(staff: Staff[], week: ClinicWeek): string {
  const doctors = staff.filter((s) => s.is_active && s.role === "DOCTOR");
  if (!doctors.length) return "No doctor is on the rota yet.";
  const parts = grouped(week.days, (d) =>
    doctorGaps(staff, week, d)
      .map((gap) => `from ${rangeLabel(gap)}`)
      .join(" and "),
  ).map(
    ([when, ds]) => `${when} ${ds.length === 1 ? `on ${dayList(ds, week.days)}` : dayList(ds, week.days)}`,
  );
  return parts.length ? `No doctor is in ${joinParts(parts)}.` : "A doctor is in for every opening hour.";
}

/** A person's week in words: "Monday to Friday 10 am to 2 pm; Saturday 10 am to 1 pm". */
export function weekSummary(staff: Staff, week: ClinicWeek): string {
  if (!hasHours(staff)) return "No set hours: works the clinic's opening hours";
  const parts = grouped([0, 1, 2, 3, 4, 5, 6], (d) => shiftsOn(staff, d).map(rangeLabel).join(" and ")).map(
    ([hours, ds]) => `${dayList(ds, week.days, false)} ${hours}`,
  );
  return parts.length ? parts.join("; ") : "No shifts set";
}

/** "2 doctors and 1 at the front desk". */
export function teamSentence(staff: Staff[]): string {
  const active = staff.filter((s) => s.is_active);
  const doctors = active.filter((s) => s.role === "DOCTOR").length;
  const desk = active.length - doctors;
  return `${doctors} doctor${doctors === 1 ? "" : "s"} and ${desk} at the front desk`;
}
