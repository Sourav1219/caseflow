"use client";

/**
 * The quiet end of every lab dashboard: who is in today (each person's shift drawn on the clinic's
 * hours, with "now"), the clinic's week, and what has happened, written as sentences on a line that
 * draws itself as you scroll (the landing page's "How it works" technique, Skiper UI skiper19, with
 * motion useScroll). No cards: hairlines and type on the paper.
 */
import {
  ClipboardCheckIcon,
  KeyRoundIcon,
  Settings2Icon,
  StethoscopeIcon,
  CalendarPlusIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";
import { motion, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Hatch } from "@/components/analytics/hatch";
import { ArrowIcon } from "@/components/fx/animated-icons";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import {
  ACTIVITY,
  CLINIC,
  NOW,
  OPEN,
  OPEN_WEEKDAYS,
  SPAN,
  STAFF,
  ago,
  timeOfDay,
  type ActivityKind,
} from "./sample";

const pct = (minutes: number) => ((minutes - OPEN) / SPAN) * 100;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ICON: Record<ActivityKind, LucideIcon> = {
  checkin: ClipboardCheckIcon,
  consult: StethoscopeIcon,
  patient: UserPlusIcon,
  booking: CalendarPlusIcon,
  signin: KeyRoundIcon,
  settings: Settings2Icon,
};

function shiftNote(shifts: [number, number][]): { on: boolean; text: string } {
  const current = shifts.find(([from, to]) => from <= NOW && NOW < to);
  if (current) return { on: true, text: `On until ${timeOfDay(current[1])}` };
  const next = shifts.find(([from]) => from > NOW);
  return next ? { on: false, text: `In at ${timeOfDay(next[0])}` } : { on: false, text: "Done for the day" };
}

function Staff() {
  return (
    <div>
      <h2 className="font-display text-2xl text-ink-heading">Who&apos;s in today</h2>
      <ul className="mt-5">
        {STAFF.map((person) => {
          const note = shiftNote(person.shifts);
          return (
            <li
              key={person.name}
              className="group grid grid-cols-[2.5rem_minmax(0,9rem)_minmax(0,1fr)] items-center gap-4 border-t border-line-soft py-3.5"
            >
              <span
                className={cn(
                  "relative grid size-10 place-items-center rounded-pill text-sm font-medium transition-colors",
                  note.on ? "bg-accent-soft text-accent-text" : "bg-subtle text-ink-muted",
                )}
              >
                {person.initials}
                {note.on ? (
                  <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-paper bg-sage" />
                ) : null}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink-heading">{person.name}</span>
                <span className="block text-xs text-ink-muted">
                  {person.role}, {note.text.toLowerCase()}
                </span>
              </span>
              <span className="relative h-2 rounded-pill bg-subtle" aria-hidden>
                {person.shifts.map(([from, to]) => (
                  <span
                    key={from}
                    className="absolute inset-y-0 origin-left rounded-pill bg-chart-1 transition-transform duration-500 group-hover:scale-y-150"
                    style={{ left: `${pct(from)}%`, width: `${pct(to) - pct(from)}%` }}
                  />
                ))}
                <span
                  className="absolute -inset-y-1.5 w-0.5 rounded-pill bg-clay"
                  style={{ left: `${pct(NOW)}%` }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 flex justify-between pl-[calc(2.5rem+9rem+2rem)] font-mono text-[10px] text-ink-muted max-sm:hidden">
        <span>9 am</span>
        <span>12 pm</span>
        <span>4 pm</span>
        <span>8 pm</span>
      </p>
      <Link href="/admin/staff" className="mt-4 inline-flex items-center gap-1 text-sm text-clay-text">
        Manage staff <ArrowIcon />
      </Link>
    </div>
  );
}

function Week() {
  return (
    <div>
      <h2 className="font-display text-2xl text-ink-heading">The clinic&apos;s week</h2>
      <p className="mt-1 text-sm text-ink-body">
        {CLINIC.hours}, {CLINIC.slot}-minute slots.
      </p>
      <ol className="mt-5 grid grid-cols-7 gap-2" aria-label="Opening days">
        {WEEKDAYS.map((name, weekday) => {
          const open = OPEN_WEEKDAYS.includes(weekday);
          return (
            <li key={name} className="text-center">
              <span
                className={cn(
                  "relative mx-auto block h-24 w-7 overflow-hidden rounded-pill border",
                  open ? "border-line-strong bg-card" : "border-dashed border-line-strong",
                  weekday === 0 && "border-chart-1",
                )}
              >
                {open ? (
                  <span className="absolute inset-x-0 bottom-0 h-full origin-bottom bg-accent-soft" />
                ) : (
                  <Hatch />
                )}
              </span>
              <span
                className={cn("mt-1.5 block text-xs", weekday === 0 ? "text-ink-heading" : "text-ink-muted")}
              >
                {name}
              </span>
              <span className="sr-only">{open ? "open" : "closed"}</span>
            </li>
          );
        })}
      </ol>
      <Link
        href="/admin/clinic-settings"
        className="mt-4 inline-flex items-center gap-1 text-sm text-clay-text"
      >
        Change hours <ArrowIcon />
      </Link>
    </div>
  );
}

function Activity() {
  const list = useRef<HTMLOListElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 80%", "end 55%"] });
  const drawn = useSpring(scrollYProgress, { stiffness: 200, damping: 30, mass: 0.4 });
  const [reached, setReached] = useState(0);
  useMotionValueEvent(drawn, "change", (p) => setReached(Math.round(p * (ACTIVITY.length - 1))));

  return (
    <div>
      <h2 className="font-display text-2xl text-ink-heading">What&apos;s happened</h2>
      <ol ref={list} className="relative mt-5 space-y-1">
        <span
          aria-hidden
          className="absolute top-3 bottom-3 left-[0.9375rem] w-px border-l border-dashed border-line-strong"
        />
        <motion.span
          aria-hidden
          className="absolute top-3 bottom-3 left-[0.9375rem] w-0.5 origin-top -translate-x-[0.5px] rounded-pill bg-sage"
          style={{ scaleY: reduced ? 1 : drawn }}
        />
        {ACTIVITY.map((entry, index) => {
          const Icon = ICON[entry.kind];
          const on = reduced || index <= reached;
          return (
            <li key={`${entry.ago}-${entry.text}`} className="relative grid grid-cols-[2rem_1fr] gap-4 py-2">
              <span
                className={cn(
                  "relative z-10 grid size-8 place-items-center rounded-pill border transition-colors duration-500",
                  on
                    ? "border-sage bg-accent-soft text-accent-text"
                    : "border-line-strong bg-paper text-ink-muted",
                )}
              >
                <Icon aria-hidden className="size-3.5" />
              </span>
              <p
                className={cn(
                  "pt-1 text-sm leading-snug transition-[opacity,translate] duration-500",
                  on ? "opacity-100" : "translate-x-1 opacity-45",
                )}
              >
                <span className="font-medium text-ink-heading">{entry.who}</span> {entry.text}
                <span className="block text-xs text-ink-muted">{ago(entry.ago)}</span>
              </p>
            </li>
          );
        })}
      </ol>
      <Link
        href="/admin/audit-log"
        className="mt-3 ml-12 inline-flex items-center gap-1 text-sm text-clay-text"
      >
        Open the audit log <ArrowIcon />
      </Link>
    </div>
  );
}

export function Housekeeping() {
  return (
    <section
      aria-label="Staff, hours and activity"
      className="grid gap-x-16 gap-y-14 border-t border-line pt-12 pb-16 lg:grid-cols-[1.25fr_1fr]"
    >
      <div className="space-y-14">
        <Staff />
        <Week />
      </div>
      <Activity />
    </section>
  );
}
