"use client";

/**
 * Lab: three directions for the admin's Staff page (today a plain table of a handful of people).
 * A, The week rota: the clinic's week, one row per person, shifts drawn Monday to Sunday, and a
 *    "doctor on duty" row that marks the hours no doctor is in.
 * B, Staff badges: each person as a clinic ID badge with their week as seven little tubes.
 * C, Who's on now: who is on shift this minute (or who's next in), then a compact directory.
 * Live staff and clinic settings; actions here only preview (the real page does them).
 */
import { useQuery } from "@tanstack/react-query";
import {
  BanIcon,
  CircleCheckIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  PencilIcon,
  UserPlusIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { Hatch } from "@/components/analytics/hatch";
import { initials } from "@/components/shell/user-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { CLINIC_TIME_ZONE } from "@/lib/patients/format";
import type { ClinicSettings, Paginated } from "@/lib/patients/types";
import type { Staff } from "@/lib/staff/types";
import { cn } from "@/lib/utils";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const toMin = (t: string | null | undefined) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : 0);
const ampm = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};
const span = ([a, b]: [number, number]) => `${ampm(a)} to ${ampm(b)}`;

type Interval = [number, number];

function shiftsOn(staff: Staff, weekday: number): Interval[] {
  return (staff.schedules ?? [])
    .filter((s) => s.weekday === weekday)
    .map((s): Interval => [toMin(s.start_time), toMin(s.end_time)])
    .sort((a, b) => a[0] - b[0]);
}

function union(intervals: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of [...intervals].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function gaps(covered: Interval[], open: Interval): Interval[] {
  const out: Interval[] = [];
  let at = open[0];
  for (const [a, b] of covered) {
    if (a > at) out.push([at, Math.min(a, open[1])]);
    at = Math.max(at, b);
  }
  if (at < open[1]) out.push([at, open[1]]);
  return out.filter(([a, b]) => b - a >= 15);
}

const hoursOf = (intervals: Interval[]) => intervals.reduce((acc, [a, b]) => acc + (b - a), 0) / 60;
const isDoctor = (s: Staff) => s.role === "DOCTOR";
const displayName = (s: Staff) => (isDoctor(s) ? `Dr. ${s.full_name}` : s.full_name);
const lastSeen = (s: Staff) => {
  if (!s.last_login) return "Never signed in";
  const minutes = Math.round((Date.now() - Date.parse(s.last_login)) / 60_000);
  if (minutes < 60) return `Signed in ${Math.max(1, minutes)} min ago`;
  if (minutes < 60 * 24) return `Signed in ${Math.round(minutes / 60)} h ago`;
  return `Signed in ${Math.round(minutes / 1440)} days ago`;
};

function Status({ staff }: { staff: Staff }) {
  if (!staff.is_active)
    return (
      <Badge variant="secondary">
        <BanIcon aria-hidden /> Deactivated
      </Badge>
    );
  if (staff.must_change_password)
    return (
      <Badge variant="warning">
        <KeyRoundIcon aria-hidden /> Temporary password
      </Badge>
    );
  return (
    <Badge variant="success">
      <CircleCheckIcon aria-hidden /> Active
    </Badge>
  );
}

const preview = () => toast.info("Lab preview: this action works on the real Staff page.");

function Actions({ staff }: { staff: Staff }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${staff.full_name}`}>
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={preview}>
          <PencilIcon /> Edit details and hours
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={preview}>
          <KeyRoundIcon /> Reset password
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={preview}>
          <BanIcon /> {staff.is_active ? "Deactivate" : "Reactivate"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Person({ staff, size = "size-10" }: { staff: Staff; size?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-pill text-sm font-medium",
        staff.is_active ? "bg-accent-soft text-accent-text" : "bg-subtle text-ink-muted",
        size,
      )}
    >
      {initials(staff.full_name)}
    </span>
  );
}

/** One day's track across the clinic's hours, with the person's shifts (or the gaps) filled. */
function DayTrack({
  intervals,
  open,
  closed,
  tone = "shift",
  delay = 0,
}: {
  intervals: Interval[];
  open: Interval;
  closed: boolean;
  tone?: "shift" | "gap" | "none";
  delay?: number;
}) {
  const width = open[1] - open[0];
  const at = (m: number) => ((m - open[0]) / width) * 100;
  if (closed)
    return (
      <span className="relative block h-3 overflow-hidden rounded-pill opacity-60">
        <Hatch />
      </span>
    );
  return (
    <span
      className={cn(
        "relative block h-3 overflow-hidden rounded-pill",
        tone === "none" ? "border border-dashed border-line-strong" : "bg-subtle",
      )}
    >
      {(tone === "none" ? [] : intervals).map(([a, b]) => (
        <span
          key={a}
          className={cn(
            "absolute inset-y-0 origin-left rounded-pill motion-safe:animate-grow-x",
            tone === "gap" ? "bg-clay/70" : "bg-chart-1 dark:bg-chart-1/55",
          )}
          style={{
            left: `${at(Math.max(a, open[0]))}%`,
            width: `${at(Math.min(b, open[1])) - at(Math.max(a, open[0]))}%`,
            animationDelay: `${delay}ms`,
          }}
        />
      ))}
    </span>
  );
}

/* ---------------------------------------------------------------- A: the week rota */

/** "2 to 5 pm", "11 am to 2 pm". */
function range([a, b]: Interval): string {
  const same = a < 720 === b <= 720;
  return same ? `${ampm(a).replace(/ (am|pm)$/, "")} to ${ampm(b)}` : `${ampm(a)} to ${ampm(b)}`;
}

/** "Monday to Friday", "Saturday", "Monday, Wednesday and Friday". */
function dayList(ds: number[], all: number[]): string {
  if (ds.length === all.length && all.length > 1) return "every opening day";
  const runs: number[][] = [];
  for (const d of ds) {
    const last = runs[runs.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d);
    else runs.push([d]);
  }
  const words = runs.map((run) =>
    run.length >= 3
      ? `${DAYS[run[0]]} to ${DAYS[run[run.length - 1]]}`
      : run.map((d) => DAYS[d]).join(" and "),
  );
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0];
}

function coverageSentence(staff: Staff[], clinic: ClinicSettings): string {
  const open: Interval = [toMin(clinic.open_time), toMin(clinic.close_time)];
  const days = (clinic.working_days ?? []) as number[];
  const doctors = staff.filter((s) => s.is_active && isDoctor(s));
  const keys = new Map<string, number[]>();
  for (const d of days) {
    const key = gaps(union(doctors.flatMap((s) => shiftsOn(s, d))), open)
      .map((g) => `from ${range(g)}`)
      .join(" and ");
    keys.set(key, [...(keys.get(key) ?? []), d]);
  }
  const parts = [...keys.entries()]
    .filter(([key]) => key)
    .map(([key, ds]) => {
      const when = dayList(ds, days);
      return `${key} ${ds.length === 1 ? `on ${when}` : when}`;
    });
  if (!parts.length) return "A doctor is in for every opening hour.";
  return `No doctor is in ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}` : parts[0]}.`;
}

export function OptionRota({
  staff,
  clinic,
  onOpen,
}: {
  staff: Staff[];
  clinic: ClinicSettings;
  onOpen: (s: Staff) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const open: Interval = [toMin(clinic.open_time), toMin(clinic.close_time)];
  const days = (clinic.working_days ?? []) as number[];
  const active = staff.filter((s) => s.is_active);
  const doctors = active.filter(isDoctor);
  const desk = active.filter((s) => s.role === "RECEPTIONIST");
  const people = [...doctors, ...desk];
  const counts = `${doctors.length} doctor${doctors.length === 1 ? "" : "s"} and ${desk.length} at the front desk`;

  return (
    <div>
      <p className="max-w-3xl font-display text-2xl leading-snug text-balance text-ink-heading">
        {counts}. {coverageSentence(staff, clinic)}
      </p>
      <p aria-live="polite" className="mt-2 h-5 text-sm text-ink-body">
        {hover ?? `Open ${span(open)}, ${clinic.slot_minutes}-minute slots. Point at a day to read it.`}
      </p>

      <div className="mt-6 overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="grid grid-cols-[14rem_repeat(7,minmax(0,1fr))] gap-x-2 pb-2 text-xs text-ink-muted">
            <span />
            {DAYS.map((day, d) => (
              <span key={day} className={cn("text-center", !days.includes(d) && "opacity-60")}>
                {day.slice(0, 3)}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-line-soft border-y border-line-soft">
            {people.map((s, row) => {
              const hasHours = (s.schedules ?? []).length > 0;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(s)}
                    className="grid w-full grid-cols-[14rem_repeat(7,minmax(0,1fr))] items-center gap-x-2 py-3 text-left transition-colors hover:bg-subtle"
                  >
                    <span className="flex min-w-0 items-center gap-3 pl-2">
                      <Person staff={s} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink-heading">
                          {displayName(s)}
                        </span>
                        <span className="block truncate text-xs text-ink-muted">
                          {s.doctor_profile?.specialization ?? (isDoctor(s) ? "Doctor" : "Front desk")}
                          {hasHours ? "" : ", no set hours"}
                        </span>
                      </span>
                    </span>
                    {DAYS.map((day, d) => {
                      const mine = shiftsOn(s, d);
                      return (
                        <span
                          key={day}
                          onPointerEnter={() =>
                            setHover(
                              !days.includes(d)
                                ? `${day}: the clinic is closed.`
                                : !hasHours
                                  ? `${displayName(s)} has no set hours; front desk staff work the clinic's hours.`
                                  : mine.length
                                    ? `${displayName(s)}, ${day}: ${mine.map(span).join(" and ")}.`
                                    : `${displayName(s)} is off on ${day}.`,
                            )
                          }
                          onPointerLeave={() => setHover(null)}
                          className="py-2"
                        >
                          <DayTrack
                            intervals={hasHours ? mine : [open]}
                            open={open}
                            closed={!days.includes(d)}
                            tone={hasHours ? "shift" : "none"}
                            delay={row * 60 + d * 25}
                          />
                        </span>
                      );
                    })}
                  </button>
                </li>
              );
            })}
            <li className="grid grid-cols-[14rem_repeat(7,minmax(0,1fr))] items-center gap-x-2 bg-paper/60 py-3">
              <span className="pl-2 text-sm text-ink-body">
                No doctor in
                <span className="block text-xs text-ink-muted">within opening hours</span>
              </span>
              {DAYS.map((day, d) => {
                const g = gaps(union(doctors.flatMap((s) => shiftsOn(s, d))), open);
                return (
                  <span
                    key={day}
                    className="py-2"
                    onPointerEnter={() =>
                      setHover(
                        !days.includes(d)
                          ? `${day}: the clinic is closed.`
                          : g.length
                            ? `${day}: no doctor ${g.map(span).join(" and ")}.`
                            : `${day}: a doctor is in all day.`,
                      )
                    }
                    onPointerLeave={() => setHover(null)}
                  >
                    <DayTrack
                      intervals={g}
                      open={open}
                      closed={!days.includes(d)}
                      tone="gap"
                      delay={300 + d * 25}
                    />
                  </span>
                );
              })}
            </li>
          </ul>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-pill bg-chart-1" /> On shift
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-pill bg-clay/70" /> No doctor in
            </span>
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

/* ---------------------------------------------------------------- B: staff badges */

function WeekTubes({ staff, clinic }: { staff: Staff; clinic: ClinicSettings }) {
  const open: Interval = [toMin(clinic.open_time), toMin(clinic.close_time)];
  const days = (clinic.working_days ?? []) as number[];
  const hasHours = (staff.schedules ?? []).length > 0;
  const full = hoursOf([open]);
  return (
    <span className="flex items-end justify-between gap-1.5" aria-hidden>
      {DAYS.map((day, d) => {
        const h = hoursOf(shiftsOn(staff, d));
        const closed = !days.includes(d);
        return (
          <span key={day} className="flex flex-1 flex-col items-center gap-1">
            <span
              className={cn(
                "relative block h-12 w-full max-w-5 overflow-hidden rounded-pill border",
                closed || !hasHours ? "border-dashed border-line-strong" : "border-line-strong bg-card",
              )}
            >
              {closed ? <Hatch /> : null}
              {!closed && hasHours ? (
                <span
                  className="absolute inset-x-0 bottom-0 origin-bottom bg-chart-1 motion-safe:animate-[cf-grow-y_500ms_cubic-bezier(0.16,1,0.3,1)_both] dark:bg-chart-1/55"
                  style={{ height: `${(h / full) * 100}%`, animationDelay: `${d * 40}ms` }}
                />
              ) : null}
            </span>
            <span className="text-[10px] text-ink-muted">{day[0]}</span>
          </span>
        );
      })}
    </span>
  );
}

export function OptionBadges({ staff, clinic }: { staff: Staff[]; clinic: ClinicSettings }) {
  const active = staff.filter((s) => s.is_active);
  const inactive = staff.filter((s) => !s.is_active);
  return (
    <div className="space-y-8">
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {active.map((s, i) => {
          const hours = hoursOf(
            (s.schedules ?? []).map((x): Interval => [toMin(x.start_time), toMin(x.end_time)]),
          );
          return (
            <motion.li
              key={s.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.35, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex flex-col rounded-lg border border-line bg-card p-6 pt-9 shadow-highlight hover:shadow-card"
            >
              {/* The badge's punched slot. */}
              <span
                aria-hidden
                className="absolute top-3.5 left-1/2 h-2 w-12 -translate-x-1/2 rounded-pill border border-line-strong bg-paper"
              />
              <div className="flex items-start justify-between gap-3">
                <Person staff={s} size="size-14 text-lg" />
                <Actions staff={s} />
              </div>
              <h3 className="mt-4 font-display text-2xl leading-tight text-ink-heading">{displayName(s)}</h3>
              <p className="text-sm text-ink-body">
                {s.doctor_profile?.specialization ?? (isDoctor(s) ? "Doctor" : "Front desk")}
              </p>
              {s.doctor_profile?.registration_number ? (
                <p className="mt-0.5 font-mono text-xs text-ink-muted">
                  Reg. {s.doctor_profile.registration_number}
                </p>
              ) : null}
              <div className="mt-5 border-t border-line-soft pt-4">
                <WeekTubes staff={s} clinic={clinic} />
                <p className="mt-2 text-xs text-ink-muted">
                  {hours ? `${hours} hours a week` : "No set hours: works the clinic's hours"}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
                <Status staff={s} />
                <span className="text-xs text-ink-muted">{lastSeen(s)}</span>
              </div>
            </motion.li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={preview}
            className="grid h-full min-h-64 w-full place-items-center rounded-lg border border-dashed border-line-strong text-ink-muted transition-colors hover:border-sage hover:text-ink-heading"
          >
            <span className="flex flex-col items-center gap-2 text-sm">
              <UserPlusIcon aria-hidden className="size-6" /> Add staff
            </span>
          </button>
        </li>
      </ul>
      {inactive.length ? (
        <p className="text-sm text-ink-muted">
          {inactive.length} deactivated: {inactive.map((s) => s.full_name).join(", ")}.
        </p>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- C: who's on now */

function clinicNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: CLINIC_TIME_ZONE,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { weekday, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function Ring({ progress }: { progress: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 68 68" className="absolute inset-0 size-full -rotate-90" aria-hidden>
      <circle cx="34" cy="34" r={r} fill="none" strokeWidth="3" className="stroke-subtle" />
      <motion.circle
        cx="34"
        cy="34"
        r={r}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-sage"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - progress) }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export function OptionNow({ staff, clinic }: { staff: Staff[]; clinic: ClinicSettings }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const now = clinicNow();
  const active = staff.filter((s) => s.is_active);
  const on = active
    .map((s) => ({
      s,
      shift: shiftsOn(s, now.weekday).find(([a, b]) => a <= now.minutes && now.minutes < b),
    }))
    .filter((x): x is { s: Staff; shift: Interval } => Boolean(x.shift));
  // Next in: the earliest shift start after now, looking up to a week ahead.
  const next = active
    .flatMap((s) =>
      Array.from({ length: 8 }, (_, ahead) => {
        const weekday = (now.weekday + ahead) % 7;
        return shiftsOn(s, weekday)
          .filter(([a]) => ahead > 0 || a > now.minutes)
          .map(([a]) => ({ s, weekday, start: a, order: ahead * 1440 + a }));
      }).flat(),
    )
    .sort((x, y) => x.order - y.order)[0];

  return (
    <div>
      <p className="text-sm text-ink-muted">On shift now</p>
      {on.length ? (
        <ul className="mt-4 flex flex-wrap gap-6">
          {on.map(({ s, shift }) => (
            <li key={s.id} className="flex items-center gap-4">
              <span className="relative grid size-[4.25rem] place-items-center">
                <Ring progress={(now.minutes - shift[0]) / (shift[1] - shift[0])} />
                <Person staff={s} size="size-12" />
              </span>
              <span>
                <span className="block font-display text-xl text-ink-heading">{displayName(s)}</span>
                <span className="block text-sm text-ink-muted">until {ampm(shift[1])}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 font-display text-2xl text-ink-heading">
          Nobody is on shift right now.
          {next ? (
            <span className="block text-base text-ink-body">
              Next in: {displayName(next.s)}, {next.weekday === now.weekday ? "today" : DAYS[next.weekday]} at{" "}
              {ampm(next.start)}.
            </span>
          ) : null}
        </p>
      )}

      <p className="mt-10 text-sm text-ink-muted">Everyone</p>
      <ul className="mt-2 divide-y divide-line-soft border-y border-line-soft">
        {staff.map((s) => {
          const isOpen = openId === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : s.id)}
                className={cn(
                  "flex w-full items-center gap-4 py-3 text-left transition-colors hover:bg-subtle",
                  !s.is_active && "opacity-60",
                )}
              >
                <Person staff={s} size="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-heading">
                    {displayName(s)}
                  </span>
                  <span className="block truncate text-xs text-ink-muted">
                    {s.doctor_profile?.specialization ?? (isDoctor(s) ? "Doctor" : "Front desk")},{" "}
                    {lastSeen(s).toLowerCase()}
                  </span>
                </span>
                <Status staff={s} />
              </button>
              <motion.div
                initial={false}
                animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="grid gap-4 pb-4 pl-[3.25rem] text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-ink-muted">Contact</p>
                    <p className="text-ink-body">{s.email || "No email"}</p>
                    <p className="font-mono text-xs text-ink-muted">{s.phone || ""}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Week</p>
                    <div className="mt-1 max-w-60">
                      <WeekTubes staff={s} clinic={clinic} />
                    </div>
                  </div>
                  <div className="flex gap-2 sm:col-span-2">
                    <Button size="sm" variant="outline" onClick={preview}>
                      <PencilIcon /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={preview}>
                      <KeyRoundIcon /> Reset password
                    </Button>
                  </div>
                </div>
              </motion.div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

const OPTIONS = [
  {
    key: "A",
    title: "The week rota",
    idea: "The clinic's week: each person's shifts Monday to Sunday, and the hours no doctor is in, said plainly.",
  },
  {
    key: "B",
    title: "Staff badges",
    idea: "Each person as a clinic ID badge, with their week as seven little tubes.",
  },
  {
    key: "C",
    title: "Who's on now",
    idea: "Who is on shift this minute (or who's next in), then a compact directory that opens in place.",
  },
];

export function StaffLab() {
  const [selected, setSelected] = useState<Staff | null>(null);
  const staff = useQuery<Paginated<Staff>>({
    queryKey: ["staff", "lab-all"],
    queryFn: ({ signal }) => api.get("/api/staff/", { params: { page_size: 100 }, signal }),
  });
  const clinic = useQuery<ClinicSettings>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get("/api/clinic-settings/"),
  });
  const people = staff.data?.results ?? [];

  return (
    <div className="space-y-16 pb-20">
      <div>
        <h2 className="font-display text-3xl text-ink-heading">Staff</h2>
        <p className="mt-1 max-w-xl text-sm text-ink-body">
          Three directions for the Staff page, with your real staff and hours. Actions only preview here.
        </p>
      </div>
      {!staff.data || !clinic.data ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : (
        OPTIONS.map((option) => (
          <section key={option.key} aria-labelledby={`staff-${option.key}`}>
            <h3 id={`staff-${option.key}`} className="font-sans text-sm font-medium text-ink-heading">
              {option.key}. {option.title}
              <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
            </h3>
            <div className="mt-4 rounded-lg border border-dashed border-line-strong p-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-ink-muted">
                  Search and filters stay as they are on the real page.
                </span>
                <Button onClick={preview}>
                  <UserPlusIcon /> Add staff
                </Button>
              </div>
              {option.key === "A" ? (
                <OptionRota staff={people} clinic={clinic.data} onOpen={setSelected} />
              ) : option.key === "B" ? (
                <OptionBadges staff={people} clinic={clinic.data} />
              ) : (
                <OptionNow staff={people} clinic={clinic.data} />
              )}
            </div>
          </section>
        ))
      )}

      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent>
          {selected ? (
            <>
              <SheetHeader>
                <SheetTitle>{displayName(selected)}</SheetTitle>
                <SheetDescription>
                  {selected.doctor_profile?.specialization ?? (isDoctor(selected) ? "Doctor" : "Front desk")}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-5 px-4 text-sm">
                <Status staff={selected} />
                <div>
                  <p className="text-xs text-ink-muted">Contact</p>
                  <p>{selected.email || "No email"}</p>
                  <p className="font-mono text-xs text-ink-muted">{selected.phone}</p>
                </div>
                <p className="text-ink-muted">{lastSeen(selected)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={preview}>
                    <PencilIcon /> Edit details and hours
                  </Button>
                  <Button size="sm" variant="outline" onClick={preview}>
                    <KeyRoundIcon /> Reset password
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
