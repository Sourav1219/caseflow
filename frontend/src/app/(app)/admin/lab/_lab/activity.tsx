"use client";

/**
 * Lab: replacements for the dashboard's "Recent activity" card (six raw audit rows: "admin_demo ·
 * Signed in user", an IP address underneath). The audit log is mostly routine (sign-ins and opened
 * records), so each option separates that routine from what an admin should notice:
 * A, Who was in, and when: one lane per person on a time axis, sessions as soft bands, marks by kind.
 * B, In sentences: one line per person summing up what they did, opening to the latest entries.
 * C, Worth a look: the few events that matter (deletions, downloads, account and settings changes)
 *    above an hour-by-hour strip of everything routine.
 * Live audit data (today or the last 7 days) or a sample clinic day.
 */
import { useQuery } from "@tanstack/react-query";
import {
  CalendarPlusIcon,
  DownloadIcon,
  FilePenLineIcon,
  KeyRoundIcon,
  LogInIcon,
  Settings2Icon,
  Trash2Icon,
  UserCogIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { api } from "@/lib/api";
import { addDays } from "@/lib/appointments/booking";
import { CLINIC_TIME_ZONE, clinicToday } from "@/lib/patients/format";
import type { Paginated } from "@/lib/patients/types";
import type { Staff } from "@/lib/staff/types";
import { cn } from "@/lib/utils";
import type { components } from "@/types/api";

type AuditRow = components["schemas"]["AuditLog"];

/* ---------------------------------------------------------------- reading the audit log */

/** routine = sign-ins and opened records; work = everyday changes; attention = worth an admin's look. */
export type Kind = "session" | "read" | "work" | "attention";

export interface Verb {
  kind: Kind;
  one: string;
  many: (n: number) => string;
  icon?: LucideIcon;
}

const v = (kind: Kind, one: string, many: (n: number) => string, icon?: LucideIcon): Verb => ({
  kind,
  one,
  many,
  icon,
});

const VERBS: Record<string, Verb> = {
  "LOGIN accounts.User": v("session", "signed in", (n) => `signed in ${n} times`, LogInIcon),
  "LOGOUT accounts.User": v("session", "signed out", (n) => `signed out ${n} times`),
  "VIEW patients.Patient": v("read", "opened a patient record", (n) => `opened ${n} patient records`),
  "VIEW cases.Visit": v("read", "opened case notes", (n) => `opened case notes ${n} times`),
  "VIEW documents.PatientDocument": v("read", "opened a document", (n) => `opened ${n} documents`),
  "CREATE cases.Visit": v("work", "started a case", (n) => `started ${n} cases`, FilePenLineIcon),
  "UPDATE cases.Visit": v(
    "work",
    "updated case notes",
    (n) => `updated case notes ${n} times`,
    FilePenLineIcon,
  ),
  "CREATE patients.Patient": v(
    "work",
    "registered a patient",
    (n) => `registered ${n} patients`,
    UserPlusIcon,
  ),
  "UPDATE patients.Patient": v(
    "work",
    "edited a patient's details",
    (n) => `edited patient details ${n} times`,
  ),
  "DELETE patients.Patient": v("attention", "deleted a patient", (n) => `deleted ${n} patients`, Trash2Icon),
  "CREATE appointments.Appointment": v(
    "work",
    "booked an appointment",
    (n) => `booked ${n} appointments`,
    CalendarPlusIcon,
  ),
  "UPDATE appointments.Appointment": v(
    "work",
    "changed an appointment",
    (n) => `changed ${n} appointments`,
    CalendarPlusIcon,
  ),
  "CREATE prescriptions.Prescription": v("work", "wrote a prescription", (n) => `wrote ${n} prescriptions`),
  "UPDATE prescriptions.Prescription": v(
    "work",
    "changed a prescription",
    (n) => `changed ${n} prescriptions`,
  ),
  "EXPORT prescriptions.Prescription": v(
    "attention",
    "downloaded a prescription",
    (n) => `downloaded ${n} prescriptions`,
    DownloadIcon,
  ),
  "CREATE documents.PatientDocument": v("work", "uploaded a document", (n) => `uploaded ${n} documents`),
  "DELETE documents.PatientDocument": v(
    "attention",
    "deleted a document",
    (n) => `deleted ${n} documents`,
    Trash2Icon,
  ),
  "CREATE accounts.User": v(
    "attention",
    "added a staff account",
    (n) => `added ${n} staff accounts`,
    UserCogIcon,
  ),
  "UPDATE accounts.User": v(
    "attention",
    "changed a staff account",
    (n) => `changed ${n} staff accounts`,
    UserCogIcon,
  ),
  "DELETE accounts.User": v(
    "attention",
    "deleted a staff account",
    (n) => `deleted ${n} staff accounts`,
    Trash2Icon,
  ),
  "UPDATE clinic.ClinicSettings": v(
    "attention",
    "changed the clinic settings",
    (n) => `changed the clinic settings ${n} times`,
    Settings2Icon,
  ),
};

/** Events whose details say more than the action does. */
const EVENTS: Record<string, Verb> = {
  password_changed: v(
    "session",
    "changed their own password",
    (n) => `changed their own password ${n} times`,
    KeyRoundIcon,
  ),
  password_reset: v("attention", "reset a staff password", (n) => `reset ${n} staff passwords`, KeyRoundIcon),
  portal_password_reset: v(
    "attention",
    "reset a patient's portal password",
    (n) => `reset ${n} portal passwords`,
    KeyRoundIcon,
  ),
  archived: v("attention", "archived a patient", (n) => `archived ${n} patients`, Trash2Icon),
  restored: v("work", "restored a patient", (n) => `restored ${n} patients`),
  visits: v("read", "opened a patient's visits", (n) => `opened patients' visits ${n} times`),
};

export function verbFor(row: Pick<AuditRow, "action" | "model_name" | "details">): {
  key: string;
  verb: Verb;
} {
  const details = (row.details ?? {}) as { event?: string; fields?: string[] };
  if (details.event && EVENTS[details.event])
    return { key: `event:${details.event}`, verb: EVENTS[details.event] };
  if (row.model_name === "accounts.User" && details.fields?.includes("is_active"))
    return {
      key: "staff-active",
      verb: v(
        "attention",
        "switched a staff account on or off",
        (n) => `switched staff accounts on or off ${n} times`,
        UserCogIcon,
      ),
    };
  const key = `${row.action} ${row.model_name}`;
  if (VERBS[key]) return { key, verb: VERBS[key] };
  const thing =
    row.model_name
      .split(".")
      .pop()
      ?.replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase() ?? "record";
  const kind: Kind =
    row.action === "VIEW"
      ? "read"
      : row.action === "DELETE" || row.action === "EXPORT"
        ? "attention"
        : "work";
  const word =
    { VIEW: "opened", CREATE: "added", UPDATE: "changed", DELETE: "deleted", EXPORT: "downloaded" }[
      row.action as string
    ] ?? row.action.toLowerCase();
  return { key, verb: v(kind, `${word} a ${thing}`, (n) => `${word} ${n} ${thing}s`) };
}

export interface Person {
  key: string;
  name: string;
  initials: string;
  role: string;
}

export interface Event {
  id: number | string;
  at: number;
  person: Person;
  key: string;
  verb: Verb;
  /** A patient code or a username the event is about, if any. */
  about: string | null;
}

const initialsOf = (name: string) =>
  name
    .replace(/^Dr\.?\s*/i, "")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function toEvents(rows: AuditRow[], staff: Staff[], me: { username: string }): Event[] {
  const people = new Map<string, Person>();
  const person = (username: string | null): Person => {
    const key = username ?? "system";
    const known = people.get(key);
    if (known) return known;
    const member = staff.find((s) => s.username === username);
    let made: Person;
    if (!username) made = { key, name: "The system", initials: "–", role: "" };
    else if (username === me.username) made = { key, name: "You", initials: "You", role: "Clinic admin" };
    else if (member)
      made = {
        key,
        name:
          member.role === "DOCTOR"
            ? `Dr. ${member.last_name || member.full_name}`
            : member.first_name || member.full_name,
        initials: initialsOf(member.full_name || username),
        role: member.role === "DOCTOR" ? "Doctor" : "Front desk",
      };
    else if (/^PCT-/.test(username))
      made = { key, name: `Patient ${username}`, initials: "Pt", role: "Patient portal" };
    else made = { key, name: username, initials: initialsOf(username), role: "" };
    people.set(key, made);
    return made;
  };
  return rows.map((row) => {
    const { key, verb } = verbFor(row);
    const details = (row.details ?? {}) as { patient_id?: string; username?: string };
    return {
      id: row.id,
      at: new Date(row.timestamp).getTime(),
      person: person(row.username || null),
      key,
      verb,
      about: row.patient_code || details.patient_id || details.username || null,
    };
  });
}

/* ---------------------------------------------------------------- sample day */

function sampleDay(): { events: Event[]; from: number; to: number } {
  const day = new Date(`${clinicToday()}T00:00:00+05:30`).getTime();
  const at = (h: number, m: number) => day + (h * 60 + m) * 60_000;
  const P: Record<string, Person> = {
    you: { key: "you", name: "You", initials: "You", role: "Clinic admin" },
    pooja: { key: "pooja", name: "Pooja", initials: "PN", role: "Front desk" },
    iyer: { key: "iyer", name: "Dr. Iyer", initials: "KI", role: "Doctor" },
    mehta: { key: "mehta", name: "Dr. Mehta", initials: "RM", role: "Doctor" },
    imran: { key: "imran", name: "Imran", initials: "IS", role: "Front desk" },
  };
  const out: Event[] = [];
  let id = 0;
  const add = (
    who: keyof typeof P,
    h: number,
    m: number,
    action: string,
    model: string,
    about: string | null = null,
    details: object = {},
  ) => {
    const { key, verb } = verbFor({ action, model_name: model, details } as AuditRow);
    out.push({ id: id++, at: at(h, m), person: P[who], key, verb, about });
  };
  add("pooja", 8, 52, "LOGIN", "accounts.User");
  for (let i = 0; i < 9; i++)
    add("pooja", 9, 5 + i * 11, "UPDATE", "appointments.Appointment", `PCT-2026-01${20 + i}`);
  add("pooja", 9, 40, "CREATE", "patients.Patient", "PCT-2026-0139");
  add("pooja", 10, 15, "CREATE", "patients.Patient", "PCT-2026-0140");
  add("pooja", 11, 16, "CREATE", "patients.Patient", "PCT-2026-0141");
  for (let i = 0; i < 4; i++) add("pooja", 10, 30 + i * 9, "CREATE", "appointments.Appointment");
  add("iyer", 8, 58, "LOGIN", "accounts.User");
  for (let i = 0; i < 9; i++) {
    add("iyer", 9, 2 + i * 15, "VIEW", "patients.Patient", `PCT-2026-01${10 + i}`);
    add("iyer", 9, 4 + i * 15, "VIEW", "cases.Visit", `PCT-2026-01${10 + i}`);
    add("iyer", 9, 12 + i * 15, "UPDATE", "cases.Visit", `PCT-2026-01${10 + i}`);
  }
  add("iyer", 10, 41, "EXPORT", "prescriptions.Prescription", "PCT-2026-0114");
  add("mehta", 10, 54, "LOGIN", "accounts.User");
  for (let i = 0; i < 4; i++) {
    add("mehta", 11, 1 + i * 12, "VIEW", "patients.Patient", `PCT-2026-00${60 + i}`);
    add("mehta", 11, 9 + i * 12, "UPDATE", "cases.Visit", `PCT-2026-00${60 + i}`);
  }
  add("you", 9, 30, "LOGIN", "accounts.User");
  add("you", 9, 34, "UPDATE", "clinic.ClinicSettings");
  add("you", 9, 41, "UPDATE", "accounts.User", "imran", { event: "password_reset" });
  add("you", 10, 2, "DELETE", "patients.Patient", "PCT-2026-0035", { patient_id: "PCT-2026-0035" });
  add("you", 11, 20, "LOGIN", "accounts.User");
  add("imran", 11, 25, "LOGIN", "accounts.User");
  add("imran", 11, 26, "UPDATE", "accounts.User", null, { event: "password_changed" });
  return { events: out.sort((a, b) => b.at - a.at), from: at(8, 0), to: at(12, 0) };
}

/* ---------------------------------------------------------------- shared helpers */

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: CLINIC_TIME_ZONE });
const dayFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  timeZone: CLINIC_TIME_ZONE,
});
export const clockOf = (ms: number) => timeFmt.format(ms).replace(" ", " ").toLowerCase();

function byPerson(events: Event[]) {
  const groups = new Map<string, { person: Person; events: Event[] }>();
  for (const event of events) {
    const group = groups.get(event.person.key) ?? { person: event.person, events: [] };
    group.events.push(event);
    groups.set(event.person.key, group);
  }
  return [...groups.values()].sort((a, b) => b.events[0].at - a.events[0].at);
}

export function Avatar({ person, className }: { person: Person; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-pill bg-accent-soft text-xs font-medium text-accent-text",
        className,
      )}
    >
      {person.initials}
    </span>
  );
}

function sentence(parts: string[]) {
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
    : (parts[0] ?? "");
}

/* ---------------------------------------------------------------- A: who was in, and when */

export function OptionLanes({ events, from, to }: { events: Event[]; from: number; to: number }) {
  const [hover, setHover] = useState<{ event: Event; x: number; y: number } | null>(null);
  const groups = byPerson(events);
  const span = Math.max(1, to - from);
  const pos = (ms: number) => ((ms - from) / span) * 100;
  // At most about six ticks: the smallest step that keeps them apart.
  const H = 3_600_000;
  const withDay = span > 20 * H;
  const most = withDay ? 4 : 6; // day-and-time labels are longer
  const step = [H, 2 * H, 3 * H, 6 * H, 12 * H, 24 * H, 48 * H].find((size) => span / size <= most) ?? 48 * H;
  // Ticks on round clinic hours (IST is UTC+5:30).
  const offset = 5.5 * H;
  const hours: number[] = [];
  for (let t = Math.ceil((from + offset) / step) * step - offset; t <= to; t += step) hours.push(t);
  const daily = step >= 24 * H;

  return (
    <div className="relative">
      <div className="relative mb-2 ml-[13rem] h-4 max-sm:ml-12" aria-hidden>
        {hours.map((t) => (
          <span
            key={t}
            className="absolute -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-ink-muted"
            style={{ left: `${pos(t)}%` }}
          >
            {daily ? dayFmt.format(t) : withDay ? `${weekdayFmt.format(t)} ${clockOf(t)}` : clockOf(t)}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-line-soft">
        {groups.map(({ person, events: own }, row) => {
          const counts = { read: 0, work: 0, attention: 0, session: 0 };
          own.forEach((e) => (counts[e.verb.kind] += 1));
          // Sessions: from each sign-in to the person's last event before a gap of over two hours.
          const sorted = [...own].sort((a, b) => a.at - b.at);
          const sessions: [number, number][] = [];
          for (const e of sorted) {
            const last = sessions[sessions.length - 1];
            if (last && e.at - last[1] < 2 * 3_600_000) last[1] = e.at;
            else sessions.push([e.at, e.at]);
          }
          return (
            <li
              key={person.key}
              className="group grid grid-cols-[13rem_minmax(0,1fr)] items-center gap-0 py-3 max-sm:grid-cols-[3rem_minmax(0,1fr)]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar person={person} />
                <span className="min-w-0 max-sm:hidden">
                  <span className="block truncate text-sm font-medium text-ink-heading">{person.name}</span>
                  <span className="block truncate text-xs text-ink-muted">
                    {counts.work + counts.attention} changes, {counts.read} opened
                  </span>
                </span>
              </span>
              <span className="relative h-8">
                <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line-soft" />
                {sessions.map(([a, b]) => (
                  <span
                    key={a}
                    aria-hidden
                    className="absolute top-1/2 h-5 origin-left -translate-y-1/2 rounded-pill bg-accent-soft motion-safe:animate-grow-x"
                    style={{
                      left: `${pos(a)}%`,
                      width: `max(0.75rem, ${pos(b) - pos(a)}%)`,
                      animationDelay: `${row * 80}ms`,
                    }}
                  />
                ))}
                {sorted.map((e, i) => (
                  <span
                    key={e.id}
                    className={cn(
                      "absolute top-1/2 -translate-1/2 transition-transform duration-200 hover:scale-150 motion-safe:animate-cell-in",
                      e.verb.kind === "attention"
                        ? "z-10 size-2.5 rotate-45 rounded-[2px] bg-clay"
                        : e.verb.kind === "work"
                          ? "size-2 rounded-pill bg-chart-1 dark:bg-chart-1/70"
                          : e.verb.kind === "session"
                            ? "h-3 w-0.5 rounded-pill bg-ink-muted"
                            : "size-1.5 rounded-pill bg-chart-1/35",
                    )}
                    style={{ left: `${pos(e.at)}%`, animationDelay: `${row * 80 + i * 4}ms` }}
                    onPointerEnter={(event) => {
                      const box = event.currentTarget.getBoundingClientRect();
                      const parent = event.currentTarget.closest("[data-lanes]")?.getBoundingClientRect();
                      if (parent)
                        setHover({
                          event: e,
                          x: box.left + box.width / 2 - parent.left,
                          y: box.top - parent.top,
                        });
                    }}
                    onPointerLeave={() => setHover(null)}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rotate-45 rounded-[2px] bg-clay" /> Worth a look
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-pill bg-chart-1" /> A change
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-pill bg-chart-1/35" /> Opened a record
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded-pill bg-ink-muted" /> Signed in or out
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-pill bg-accent-soft" /> Working
        </span>
      </p>
      {hover ? (
        <div
          role="status"
          className="pointer-events-none absolute z-20 w-max max-w-64 -translate-x-1/2 -translate-y-full rounded-md bg-inverse px-3 py-2 text-xs text-on-inverse-body shadow-card"
          style={{ left: hover.x, top: hover.y - 8 }}
        >
          <span className="font-medium text-on-inverse">{hover.event.person.name}</span>{" "}
          {hover.event.verb.one}
          {hover.event.about ? ` (${hover.event.about})` : ""}, {clockOf(hover.event.at)}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- B: in sentences */

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Back-to-back identical entries (newest first) folded into one: "Signed in 8 times, since 10:59 pm". */
function runs(events: Event[]) {
  const out: { first: Event; last: Event; count: number }[] = [];
  for (const e of events) {
    const run = out[out.length - 1];
    if (run && run.first.key === e.key && run.first.verb.kind !== "attention") {
      run.last = e;
      run.count += 1;
    } else out.push({ first: e, last: e, count: 1 });
  }
  return out;
}

export function OptionDigest({ events }: { events: Event[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = byPerson(events);
  return (
    <ul className="divide-y divide-line-soft">
      {groups.map(({ person, events: own }, row) => {
        // What they did, most telling first: worth a look, then changes, then routine.
        const tally = new Map<string, { verb: Verb; n: number }>();
        for (const e of own) tally.set(e.key, { verb: e.verb, n: (tally.get(e.key)?.n ?? 0) + 1 });
        const rank: Record<Kind, number> = { attention: 0, work: 1, read: 2, session: 3 };
        const parts = [...tally.values()].sort((a, b) => rank[a.verb.kind] - rank[b.verb.kind] || b.n - a.n);
        const shown = parts.slice(0, 3).map(({ verb, n }) => (n === 1 ? verb.one : verb.many(n)));
        const hidden = parts.length - shown.length;
        const flagged = parts.some((p) => p.verb.kind === "attention");
        const first = own[own.length - 1].at;
        const last = own[0].at;
        const isOpen = open === person.key;
        return (
          <li
            key={person.key}
            className="motion-safe:animate-[lab-fade_500ms_ease-out_both]"
            style={{ animationDelay: `${row * 90}ms` }}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : person.key)}
              className="group flex w-full items-start gap-4 rounded-md py-4 text-left outline-none focus-visible:shadow-[var(--focus-ring)]"
            >
              <Avatar
                person={person}
                className={flagged ? "ring-2 ring-clay ring-offset-2 ring-offset-card" : undefined}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.95rem] leading-snug text-ink-body">
                  <span className="font-medium text-ink-heading">{person.name}</span> {sentence(shown)}
                  {hidden ? (
                    <span className="text-ink-muted">
                      , and {hidden} other thing{hidden === 1 ? "" : "s"}
                    </span>
                  ) : null}
                  .
                </span>
                <span className="mt-1 block text-xs text-ink-muted">
                  {first === last ? clockOf(last) : `${clockOf(first)} to ${clockOf(last)}`}
                  {person.role ? `, ${person.role.toLowerCase()}` : ""}
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "mt-1.5 text-ink-muted transition-transform duration-300 group-hover:text-ink-heading",
                  isOpen && "rotate-90",
                )}
              >
                ›
              </span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen ? (
                <motion.ol
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="ml-[3.25rem] overflow-hidden border-l border-line pl-4"
                >
                  {runs(own)
                    .slice(0, 8)
                    .map((run) => (
                      <li key={run.first.id} className="flex gap-3 py-1 text-sm first:pt-0 last:pb-4">
                        <span className="w-16 shrink-0 font-mono text-xs text-ink-muted">
                          {clockOf(run.first.at)}
                        </span>
                        <span
                          className={run.first.verb.kind === "attention" ? "text-clay-text" : "text-ink-body"}
                        >
                          {capital(run.count > 1 ? run.first.verb.many(run.count) : run.first.verb.one)}
                          {run.count === 1 && run.first.about ? (
                            <span className="text-ink-muted"> {run.first.about}</span>
                          ) : null}
                          {run.count > 1 ? (
                            <span className="text-ink-muted">, since {clockOf(run.last.at)}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  {runs(own).length > 8 ? (
                    <li className="pb-4 text-xs text-ink-muted">and more in the audit log</li>
                  ) : null}
                </motion.ol>
              ) : null}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------------- C: worth a look */

export function OptionAttention({ events, from, to }: { events: Event[]; from: number; to: number }) {
  const allFlagged = events.filter((e) => e.verb.kind === "attention");
  const flagged = allFlagged.slice(0, 5);
  const routine = events.filter((e) => e.verb.kind !== "attention");
  const buckets = 24;
  const size = Math.max(1, (to - from) / buckets);
  const counts = Array.from({ length: buckets }, () => ({ read: 0, work: 0, session: 0 }));
  for (const e of routine) {
    const i = Math.min(buckets - 1, Math.max(0, Math.floor((e.at - from) / size)));
    counts[i][e.verb.kind as "read" | "work" | "session"] += 1;
  }
  const max = Math.max(1, ...counts.map((c) => c.read + c.work + c.session));
  const people = new Set(routine.map((e) => e.person.key)).size;
  const signIns = routine.filter((e) => e.key === "LOGIN accounts.User").length;
  const opened = routine.filter((e) => e.verb.kind === "read").length;
  const changes = routine.filter((e) => e.verb.kind === "work").length;

  return (
    <div>
      <p className="text-sm text-ink-muted">Worth a look</p>
      {flagged.length ? (
        <ol className="mt-3 space-y-2">
          {flagged.map((e, i) => {
            const Icon = e.verb.icon ?? Trash2Icon;
            return (
              <li
                key={e.id}
                className="flex items-center gap-4 rounded-md border border-line bg-paper px-4 py-3 motion-safe:animate-[lab-rise_500ms_cubic-bezier(0.16,1,0.3,1)_both]"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-pill bg-clay-tint text-clay-text">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-sm text-ink-body">
                  <span className="font-medium text-ink-heading">{e.person.name}</span> {e.verb.one}
                  {e.about ? <span className="font-mono text-xs text-ink-muted"> {e.about}</span> : null}
                </span>
                <span className="shrink-0 font-mono text-xs text-ink-muted">{clockOf(e.at)}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-3 rounded-md border border-dashed border-line-strong px-4 py-5 text-sm text-ink-body">
          Nothing unusual: no deletions, downloads, or changes to accounts or settings.
        </p>
      )}
      {allFlagged.length > flagged.length ? (
        <p className="mt-2 text-sm text-clay-text">
          {allFlagged.length - flagged.length} more in the audit log
        </p>
      ) : null}

      <p className="mt-8 text-sm text-ink-muted">Everything else</p>
      <div className="mt-3 flex h-16 items-end gap-[3px]" aria-hidden>
        {counts.map((c, i) => {
          const total = c.read + c.work + c.session;
          return (
            <span key={i} className="flex h-full flex-1 flex-col justify-end gap-px">
              {total ? (
                <>
                  <span
                    className="origin-bottom rounded-t-[3px] bg-chart-1/30 motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both]"
                    style={{
                      height: `${((c.read + c.session) / max) * 100}%`,
                      animationDelay: `${i * 18}ms`,
                    }}
                  />
                  {c.work ? (
                    <span
                      className="origin-bottom rounded-[3px] bg-chart-1 motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both] dark:bg-chart-1/60"
                      style={{ height: `${(c.work / max) * 100}%`, animationDelay: `${i * 18}ms` }}
                    />
                  ) : null}
                </>
              ) : (
                <span className="h-px bg-line-strong" />
              )}
            </span>
          );
        })}
      </div>
      <p className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-muted">
        <span>{clockOf(from)}</span>
        <span>{clockOf(to)}</span>
      </p>
      <p className="mt-3 text-sm text-ink-body">
        {people} {people === 1 ? "person" : "people"} signed in {signIns} times, opened {opened} records and
        made {changes} everyday changes.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

type Source = "today" | "week" | "sample";

function useActivity(source: Source) {
  const { user } = useAuth();
  const today = clinicToday();
  const after = source === "week" ? addDays(today, -6) : today;
  const audit = useQuery<AuditRow[]>({
    enabled: source !== "sample",
    queryKey: ["audit-logs", "lab", after],
    queryFn: async ({ signal }) => {
      const rows: AuditRow[] = [];
      for (let page = 1; page <= 3; page++) {
        const data = await api.get<Paginated<AuditRow>>("/api/audit-logs/", {
          params: { date_after: after, page_size: 100, page },
          signal,
        });
        rows.push(...data.results);
        if (!data.next) break;
      }
      return rows;
    },
  });
  const staff = useQuery<Paginated<Staff>>({
    enabled: source !== "sample",
    queryKey: ["staff", "lab"],
    queryFn: ({ signal }) => api.get("/api/staff/", { params: { page_size: 100 }, signal }),
  });
  return useMemo(() => {
    if (source === "sample") return sampleDay();
    if (!audit.data || !staff.data) return null;
    const events = toEvents(audit.data, staff.data.results, user);
    if (!events.length) return { events, from: 0, to: 1 }; // the panel says "Nothing recorded"
    const from = Math.min(...events.map((e) => e.at));
    const to = Math.max(...events.map((e) => e.at));
    const pad = Math.max(10 * 60_000, (to - from) * 0.03);
    return { events, from: from - pad, to: to + pad };
  }, [source, audit.data, staff.data, user]);
}

const OPTIONS = [
  {
    key: "A",
    title: "Who was in, and when",
    idea: "One lane per person: working stretches as soft bands, every action a mark by kind; clay diamonds are worth a look.",
  },
  {
    key: "B",
    title: "In sentences",
    idea: "One line per person saying what they did, most telling first; open a line for the latest entries.",
  },
  {
    key: "C",
    title: "Worth a look",
    idea: "Only what an admin should notice, in full; everything routine folded into one strip and one sentence.",
  },
];

export function ActivityLab() {
  const [source, setSource] = useState<Source>("sample");
  const data = useActivity(source);
  return (
    <div className="space-y-14 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-ink-heading">Recent activity</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-body">
            Three ways to replace the list of raw audit rows, at the width the card has on the dashboard.
          </p>
        </div>
        <div
          role="group"
          aria-label="Data"
          className="inline-flex rounded-pill border border-line bg-card p-1"
        >
          {(
            [
              ["sample", "Sample day"],
              ["today", "Live: today"],
              ["week", "Live: 7 days"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={source === value}
              onClick={() => setSource(value)}
              className={cn(
                "h-8 rounded-pill px-3.5 text-xs font-medium whitespace-nowrap transition-colors",
                source === value
                  ? "bg-subtle text-ink-heading shadow-highlight"
                  : "text-ink-muted hover:text-ink-heading",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {OPTIONS.map((option) => (
        <section key={option.key} aria-labelledby={`act-${option.key}`}>
          <h3 id={`act-${option.key}`} className="text-sm font-medium text-ink-heading">
            {option.key}. {option.title}
            <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
          </h3>
          <div className="mt-4 grid gap-5 lg:grid-cols-3">
            <div
              data-lanes
              className="relative rounded-lg border border-line bg-card p-6 shadow-highlight lg:col-span-2"
            >
              <h4 className="mb-5 font-display text-2xl text-ink-heading">Recent activity</h4>
              {!data ? (
                <p className="text-sm text-ink-muted">Loading…</p>
              ) : !data.events.length ? (
                <p className="text-sm text-ink-muted">Nothing recorded in this period.</p>
              ) : option.key === "A" ? (
                <OptionLanes events={data.events} from={data.from} to={data.to} />
              ) : option.key === "B" ? (
                <OptionDigest events={data.events} />
              ) : (
                <OptionAttention events={data.events} from={data.from} to={data.to} />
              )}
            </div>
            <div className="hidden place-items-center rounded-lg border border-dashed border-line-strong text-sm text-ink-muted lg:grid">
              Staff and clinic settings stay here
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
