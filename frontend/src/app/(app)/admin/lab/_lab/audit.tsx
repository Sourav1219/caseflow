"use client";

/**
 * Lab: three directions for the Audit log page (today a raw table: timestamp to the second, username,
 * an action badge, "User #10"). The log must stay complete and searchable, so every entry is still
 * there; each option makes it readable and findable:
 * A, Day book: sentences under day headings, repeats folded, entries worth a look marked, a side
 *    panel that explains an entry in words (what changed, which device).
 * B, The month at a glance: the day book under a 30-day strip; choose a day to read it.
 * C, Trails: choose a person or a patient and read their trail, split into sessions.
 * Live audit data (the latest 500 entries) and the shared wording from the activity lab.
 */
import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { CLINIC_TIME_ZONE, clinicToday } from "@/lib/patients/format";
import type { Paginated } from "@/lib/patients/types";
import type { Staff } from "@/lib/staff/types";
import { cn } from "@/lib/utils";
import type { components } from "@/types/api";

import { clockOf, toEvents, type Event } from "./activity";

type AuditRow = components["schemas"]["AuditLog"];

/* ---------------------------------------------------------------- shared */

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TIME_ZONE });
const longDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: CLINIC_TIME_ZONE,
});
const shortDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: CLINIC_TIME_ZONE,
});
const full = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const dayOf = (ms: number) => dayFmt.format(ms);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function dayHeading(day: string): string {
  const today = clinicToday();
  const yesterday = dayOf(new Date(`${today}T12:00:00+05:30`).getTime() - 86_400_000);
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  return longDay.format(new Date(`${day}T12:00:00+05:30`));
}

/** Back-to-back entries by the same person of the same kind within half an hour, folded into one. */
interface Fold {
  events: Event[];
}
function fold(events: Event[]): Fold[] {
  const out: Fold[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    const prev = last?.events[last.events.length - 1];
    if (
      last &&
      prev &&
      prev.person.key === e.person.key &&
      prev.key === e.key &&
      e.verb.kind !== "attention" &&
      prev.at - e.at < 30 * 60_000
    )
      last.events.push(e);
    else out.push({ events: [e] });
  }
  return out;
}

function browserOf(ua: string): string {
  if (!ua) return "Unknown";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : /python|curl|httpie/i.test(ua)
            ? "A script"
            : "A browser";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

const RECORD: Record<string, string> = {
  "accounts.User": "User account",
  "patients.Patient": "Patient record",
  "cases.Visit": "Case notes (visit)",
  "appointments.Appointment": "Appointment",
  "prescriptions.Prescription": "Prescription",
  "documents.PatientDocument": "Document",
  "clinic.ClinicSettings": "Clinic settings",
};

function detailLines(row: AuditRow): string[] {
  const details = (row.details ?? {}) as Record<string, unknown>;
  const lines: string[] = [];
  const nice = (key: string) => key.replace(/_/g, " ");
  for (const [key, value] of Object.entries(details)) {
    if (key === "fields" && Array.isArray(value))
      lines.push(`Changed: ${value.map((v) => nice(String(v))).join(", ")}`);
    else if (key === "event") lines.push(`Event: ${nice(String(value))}`);
    else if (key === "from") lines.push(`From: ${nice(String(value)).toLowerCase()}`);
    else if (key === "to") lines.push(`To: ${nice(String(value)).toLowerCase()}`);
    else if (key === "by") lines.push(`Done by the ${String(value)}`);
    else
      lines.push(
        `${capital(nice(key))}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`,
      );
  }
  return lines;
}

function EntryText({ e, count = 1 }: { e: Event; count?: number }) {
  const flagged = e.verb.kind === "attention";
  return (
    <span className="min-w-0 flex-1 text-sm leading-snug">
      <span className="font-medium text-ink-heading">{e.person.name}</span>{" "}
      <span className={flagged ? "text-clay-text" : "text-ink-body"}>
        {count > 1 ? e.verb.many(count) : e.verb.one}
      </span>
      {e.about && count === 1 ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-muted"> {e.about}</span>
      ) : null}
    </span>
  );
}

function Mark({ e }: { e: Event }) {
  return e.verb.kind === "attention" ? (
    <span aria-label="Worth a look" className="mt-1.5 size-2 shrink-0 rotate-45 rounded-[2px] bg-clay" />
  ) : (
    <span
      aria-hidden
      className={cn(
        "mt-1.5 size-2 shrink-0 rounded-pill",
        e.verb.kind === "work" ? "bg-chart-1" : "bg-line-strong",
      )}
    />
  );
}

/** Entries of one or more days: day headings, folded repeats, a click opens an entry. */
function DayBook({ events, onOpen }: { events: Event[]; onOpen: (e: Event) => void }) {
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const days = new Map<string, Event[]>();
  for (const e of events) days.set(dayOf(e.at), [...(days.get(dayOf(e.at)) ?? []), e]);
  return (
    <div className="space-y-8">
      {[...days.entries()].map(([day, own]) => {
        const flagged = own.filter((e) => e.verb.kind === "attention").length;
        return (
          <section key={day}>
            <header className="sticky top-0 z-10 flex items-baseline justify-between gap-3 border-b border-line bg-card py-2">
              <h4 className="font-display text-xl text-ink-heading">{dayHeading(day)}</h4>
              <span className="text-xs text-ink-muted">
                {own.length} entr{own.length === 1 ? "y" : "ies"}
                {flagged ? <span className="text-clay-text">, {flagged} worth a look</span> : null}
              </span>
            </header>
            <ol className="divide-y divide-line-soft">
              {fold(own).map(({ events: group }) => {
                const e = group[0];
                const id = String(e.id);
                const open = unfolded === id;
                const many = group.length > 1;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => (many ? setUnfolded(open ? null : id) : onOpen(e))}
                      className="flex w-full items-start gap-3 rounded-sm px-1 py-2.5 text-left transition-colors outline-none hover:bg-subtle focus-visible:shadow-[var(--focus-ring)]"
                    >
                      <span className="w-[4.5rem] shrink-0 pt-px font-mono text-xs text-ink-muted">
                        {clockOf(e.at)}
                      </span>
                      <Mark e={e} />
                      <EntryText e={e} count={group.length} />
                      {many ? (
                        <span className="flex shrink-0 items-center gap-1 text-xs text-ink-muted">
                          since {clockOf(group[group.length - 1].at)}
                          <ChevronRightIcon
                            aria-hidden
                            className={cn("size-3.5 transition-transform", open && "rotate-90")}
                          />
                        </span>
                      ) : (
                        <ChevronRightIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
                      )}
                    </button>
                    {many && open ? (
                      <motion.ol
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="mb-2 ml-[5.75rem] overflow-hidden border-l border-line pl-3"
                      >
                        {group.map((one) => (
                          <li key={one.id}>
                            <button
                              type="button"
                              onClick={() => onOpen(one)}
                              className="flex w-full gap-3 rounded-sm px-1 py-1 text-left text-sm hover:bg-subtle"
                            >
                              <span className="w-[4.5rem] shrink-0 font-mono text-xs text-ink-muted">
                                {clockOf(one.at)}
                              </span>
                              <EntryText e={one} />
                            </button>
                          </li>
                        ))}
                      </motion.ol>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function EntrySheet({
  event,
  row,
  onClose,
}: {
  event: Event | null;
  row: AuditRow | undefined;
  onClose: () => void;
}) {
  return (
    <Sheet open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto">
        {event && row ? (
          <>
            <SheetHeader>
              <SheetTitle className="font-display text-2xl leading-tight">
                {event.person.name} {event.verb.one}
              </SheetTitle>
              <SheetDescription>{full.format(event.at)}</SheetDescription>
            </SheetHeader>
            <dl className="divide-y divide-line-soft px-4 text-sm">
              {(
                [
                  [
                    "Who",
                    `${event.person.name}${event.person.role ? `, ${event.person.role.toLowerCase()}` : ""}${row.username ? ` (${row.username})` : ""}`,
                  ],
                  [
                    "Record",
                    `${RECORD[row.model_name] ?? (row.model_name || "–")}${row.object_id ? `, number ${row.object_id}` : ""}`,
                  ],
                  ["Patient", row.patient_code || "None"],
                  ...detailLines(row).map((line): [string, string] => ["Details", line]),
                  ["Device", browserOf(row.user_agent)],
                  ["IP address", row.ip_address ?? "Unknown"],
                ] as [string, string][]
              ).map(([label, value], i) => (
                <div key={`${label}-${i}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-2.5">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd
                    className={cn(
                      "min-w-0 break-words text-ink-heading",
                      (label === "IP address" || label === "Patient") && "font-mono",
                    )}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="px-4 pt-2 pb-6 text-xs text-ink-muted">Entries can&apos;t be changed or deleted.</p>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- A: day book */

export function OptionDayBook({ events, onOpen }: { events: Event[]; onOpen: (e: Event) => void }) {
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [who, setWho] = useState<string>("");
  const people = [...new Map(events.map((e) => [e.person.key, e.person])).values()];
  const shown = events.filter(
    (e) => (!flaggedOnly || e.verb.kind === "attention") && (!who || e.person.key === who),
  );
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Who"
          className="inline-flex flex-wrap rounded-pill border border-line bg-card p-1"
        >
          {[{ key: "", name: "Everyone" }, ...people].map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={who === p.key}
              onClick={() => setWho(p.key)}
              className={cn(
                "h-8 rounded-pill px-3.5 text-xs font-medium",
                who === p.key
                  ? "bg-subtle text-ink-heading shadow-highlight"
                  : "text-ink-muted hover:text-ink-heading",
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={flaggedOnly}
          onClick={() => setFlaggedOnly(!flaggedOnly)}
          className={cn(
            "flex h-10 items-center gap-2 rounded-pill border px-4 text-xs font-medium",
            flaggedOnly
              ? "border-clay bg-clay-tint text-clay-text"
              : "border-line bg-card text-ink-muted hover:text-ink-heading",
          )}
        >
          <span className="size-2 rotate-45 rounded-[2px] bg-clay" /> Only worth a look
        </button>
      </div>
      <DayBook events={shown.slice(0, 160)} onOpen={onOpen} />
    </div>
  );
}

/* ---------------------------------------------------------------- B: the month at a glance */

export function OptionStrip({ events, onOpen }: { events: Event[]; onOpen: (e: Event) => void }) {
  const today = clinicToday();
  const days = Array.from({ length: 30 }, (_, i) =>
    dayOf(new Date(`${today}T12:00:00+05:30`).getTime() - (29 - i) * 86_400_000),
  );
  const tally = new Map(days.map((d) => [d, { routine: 0, work: 0, attention: 0 }]));
  for (const e of events) {
    const t = tally.get(dayOf(e.at));
    if (!t) continue;
    if (e.verb.kind === "attention") t.attention += 1;
    else if (e.verb.kind === "work") t.work += 1;
    else t.routine += 1;
  }
  const busiest = Math.max(1, ...[...tally.values()].map((t) => t.routine + t.work + t.attention));
  const latest = [...days].reverse().find((d) => {
    const t = tally.get(d)!;
    return t.routine + t.work + t.attention > 0;
  });
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [hover, setHover] = useState<string | null>(null);
  const day = chosen ?? latest ?? today;
  const read = (d: string) => {
    const t = tally.get(d)!;
    const n = t.routine + t.work + t.attention;
    return `${shortDay.format(new Date(`${d}T12:00:00+05:30`))}: ${n ? `${n} entries, ${t.work} changes${t.attention ? `, ${t.attention} worth a look` : ""}` : "nothing recorded"}.`;
  };
  return (
    <div>
      <div className="flex h-24 items-end gap-1" onPointerLeave={() => setHover(null)}>
        {days.map((d, i) => {
          const t = tally.get(d)!;
          const n = t.routine + t.work + t.attention;
          const h = (v: number) => `${(v / busiest) * 100}%`;
          return (
            <button
              key={d}
              type="button"
              aria-label={read(d)}
              aria-pressed={d === day}
              onClick={() => setChosen(d)}
              onPointerEnter={() => setHover(d)}
              className={cn(
                "group flex h-full flex-1 flex-col justify-end gap-px rounded-sm outline-none focus-visible:shadow-[var(--focus-ring)]",
                d === day && "bg-subtle",
              )}
            >
              {t.attention ? (
                <span className="mx-auto mb-0.5 size-1.5 rotate-45 rounded-[1px] bg-clay" />
              ) : null}
              {n ? (
                <>
                  <span
                    className="origin-bottom rounded-t-[3px] bg-chart-1/30 motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both]"
                    style={{ height: h(t.routine), animationDelay: `${i * 14}ms` }}
                  />
                  {t.work + t.attention ? (
                    <span
                      className="origin-bottom rounded-[3px] bg-chart-1 motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both] dark:bg-chart-1/60"
                      style={{ height: h(t.work + t.attention), animationDelay: `${i * 14}ms` }}
                    />
                  ) : null}
                </>
              ) : (
                <span className="h-px bg-line-strong" />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-muted">
        <span>{shortDay.format(new Date(`${days[0]}T12:00:00+05:30`))}</span>
        <span>Today</span>
      </p>
      <p aria-live="polite" className="mt-2 h-5 text-sm text-ink-body">
        {hover ? read(hover) : "Choose a day to read it. Diamonds mark days with something worth a look."}
      </p>
      <div className="mt-6">
        <DayBook events={events.filter((e) => dayOf(e.at) === day)} onOpen={onOpen} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- C: trails */

export function OptionTrails({ events, onOpen }: { events: Event[]; onOpen: (e: Event) => void }) {
  const people = [...new Map(events.map((e) => [e.person.key, e.person])).values()];
  const patientCounts = new Map<string, number>();
  for (const e of events)
    if (e.about && /^PCT-/.test(e.about)) patientCounts.set(e.about, (patientCounts.get(e.about) ?? 0) + 1);
  const patients = [...patientCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([code]) => code);
  const [subject, setSubject] = useState<{ kind: "person" | "patient"; key: string }>({
    kind: "patient",
    key: patients[0] ?? "",
  });
  const trail = events.filter((e) =>
    subject.kind === "person" ? e.person.key === subject.key : e.about === subject.key,
  );
  // Sessions: a pause of over 45 minutes starts a new one.
  const sessions: Event[][] = [];
  for (const e of trail) {
    const last = sessions[sessions.length - 1];
    if (last && last[last.length - 1].at - e.at < 45 * 60_000) last.push(e);
    else sessions.push([e]);
  }
  const chip = (kind: "person" | "patient", key: string, label: string) => (
    <button
      key={`${kind}-${key}`}
      type="button"
      aria-pressed={subject.kind === kind && subject.key === key}
      onClick={() => setSubject({ kind, key })}
      className={cn(
        "h-8 rounded-pill border px-3.5 text-xs font-medium",
        subject.kind === kind && subject.key === key
          ? "border-transparent bg-accent-soft text-accent-text"
          : "border-line bg-card text-ink-muted hover:text-ink-heading",
        kind === "patient" && "font-mono",
      )}
    >
      {label}
    </button>
  );
  const label =
    subject.kind === "patient" ? `Patient ${subject.key}` : people.find((p) => p.key === subject.key)?.name;
  return (
    <div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs text-ink-muted">People</span>
          {people.map((p) => chip("person", p.key, p.name))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs text-ink-muted">Patients</span>
          {patients.map((code) => chip("patient", code, code))}
          <span className="text-xs text-ink-muted">or search any patient ID</span>
        </div>
      </div>

      <p className="mt-6 font-display text-2xl text-ink-heading">
        {label}: {trail.length} entr{trail.length === 1 ? "y" : "ies"} in {sessions.length} session
        {sessions.length === 1 ? "" : "s"}
      </p>
      <ol className="relative mt-5 space-y-5 pl-8">
        <span aria-hidden className="absolute top-2 bottom-2 left-[0.6875rem] w-px bg-line-strong" />
        {sessions.slice(0, 12).map((session, i) => {
          const first = session[session.length - 1];
          const last = session[0];
          const flagged = session.some((e) => e.verb.kind === "attention");
          return (
            <motion.li
              key={String(last.id)}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: i * 0.05 }}
              className="relative"
            >
              <span
                aria-hidden
                className={cn(
                  "absolute top-1.5 -left-[1.6rem] size-3 rounded-pill border-2 border-card",
                  flagged ? "bg-clay" : "bg-chart-1",
                )}
              />
              <p className="text-sm text-ink-muted">
                {shortDay.format(first.at)},{" "}
                {first.at === last.at ? clockOf(first.at) : `${clockOf(first.at)} to ${clockOf(last.at)}`}
              </p>
              <ol className="mt-1.5 rounded-md border border-line bg-paper px-3 py-1">
                {fold(session)
                  .slice(0, 12)
                  .map(({ events: group }) => (
                    <li key={String(group[0].id)}>
                      <button
                        type="button"
                        onClick={() => onOpen(group[0])}
                        className="flex w-full items-start gap-3 py-1.5 text-left"
                      >
                        <Mark e={group[0]} />
                        <EntryText e={group[0]} count={group.length} />
                      </button>
                    </li>
                  ))}
                {fold(session).length > 12 ? (
                  <li className="py-1.5 text-xs text-ink-muted">
                    and {fold(session).length - 12} more in this session
                  </li>
                ) : null}
              </ol>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

const OPTIONS = [
  {
    key: "A",
    title: "Day book",
    idea: "Sentences under day headings, repeats folded, entries worth a look in clay; an entry opens in words.",
  },
  {
    key: "B",
    title: "The month at a glance",
    idea: "The same day book under a 30-day strip; choose a day to read it.",
  },
  {
    key: "C",
    title: "Trails",
    idea: "Choose a person or a patient and read their trail, split into sessions.",
  },
];

export function AuditLab() {
  const { user } = useAuth();
  const [opened, setOpened] = useState<Event | null>(null);
  const rows = useQuery<AuditRow[]>({
    queryKey: ["audit-logs", "lab-500"],
    queryFn: async ({ signal }) => {
      const all: AuditRow[] = [];
      for (let page = 1; page <= 5; page++) {
        const data = await api.get<Paginated<AuditRow>>("/api/audit-logs/", {
          params: { page_size: 100, page },
          signal,
        });
        all.push(...data.results);
        if (!data.next) break;
      }
      return all;
    },
  });
  const staff = useQuery<Paginated<Staff>>({
    queryKey: ["staff", "lab"],
    queryFn: ({ signal }) => api.get("/api/staff/", { params: { page_size: 100 }, signal }),
  });
  const events = useMemo(
    () => (rows.data && staff.data ? toEvents(rows.data, staff.data.results, user) : null),
    [rows.data, staff.data, user],
  );
  const byId = useMemo(() => new Map((rows.data ?? []).map((row) => [String(row.id), row])), [rows.data]);

  return (
    <div className="space-y-16 pb-20">
      <div>
        <h2 className="font-display text-3xl text-ink-heading">Audit log</h2>
        <p className="mt-1 max-w-xl text-sm text-ink-body">
          Three directions, with your latest 500 entries. Every entry stays; the real page keeps its filters
          and pages.
        </p>
      </div>
      {!events ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : (
        OPTIONS.map((option) => (
          <section key={option.key} aria-labelledby={`audit-${option.key}`}>
            <h3 id={`audit-${option.key}`} className="font-sans text-sm font-medium text-ink-heading">
              {option.key}. {option.title}
              <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
            </h3>
            <div className="mt-4 max-h-[46rem] overflow-y-auto rounded-lg border border-line bg-card p-6 shadow-highlight">
              {option.key === "A" ? (
                <OptionDayBook events={events} onOpen={setOpened} />
              ) : option.key === "B" ? (
                <OptionStrip events={events} onOpen={setOpened} />
              ) : (
                <OptionTrails events={events} onOpen={setOpened} />
              )}
            </div>
          </section>
        ))
      )}
      <EntrySheet
        event={opened}
        row={opened ? byId.get(String(opened.id)) : undefined}
        onClose={() => setOpened(null)}
      />
    </div>
  );
}
