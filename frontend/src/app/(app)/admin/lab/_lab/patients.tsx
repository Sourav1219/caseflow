"use client";

/**
 * Lab: three directions for the Patients list (today a sortable table: name, ID, age and gender,
 * phone, registered; reception and doctors also see last visit and an allergy marker). Shown as the
 * admin sees it (no medical data); each direction keeps its role's extra facts on the real page.
 * A, Card index: patients as index cards with a file tab (the patient ID), letter dividers and an
 *    A-Z rail that jumps to a letter.
 * B, The register over time: twelve months of registrations as dots (one per patient); choose a
 *    month to read it; the list below is grouped by month.
 * C, Find first: one large search that finds as you type (matches highlighted, arrow keys and Enter),
 *    and the latest registrations as quick links.
 * Live patients (the first 300 active records); cards and rows open the real profile.
 */
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { SearchIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type KeyboardEvent } from "react";

import { PatientAvatar } from "@/components/patients/patient-avatar";
import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { CLINIC_TIME_ZONE, GENDERS, clinicToday, labelOf } from "@/lib/patients/format";
import type { Paginated, PatientRow } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

const month = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const monthName = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: CLINIC_TIME_ZONE,
});
const monthShort = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: CLINIC_TIME_ZONE });
const ym = (iso: string) => month.format(new Date(iso)); // "2026-11"
const ageGender = (p: PatientRow) => `${p.age}, ${labelOf(GENDERS, p.gender).toLowerCase()}`;
const registered = (p: PatientRow) =>
  `registered ${formatDistanceToNowStrict(new Date(p.created_at), { addSuffix: true })}`;

/* ---------------------------------------------------------------- A: card index */

export function OptionCardIndex({ patients }: { patients: PatientRow[] }) {
  const access = usePatientAccess();
  const sorted = [...patients].sort((a, b) => a.full_name.localeCompare(b.full_name));
  const letters = new Map<string, PatientRow[]>();
  for (const p of sorted) {
    const letter = p.full_name.charAt(0).toUpperCase();
    letters.set(letter, [...(letters.get(letter) ?? []), p]);
  }
  const jump = (letter: string) =>
    document.getElementById(`letter-${letter}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_1.5rem] gap-4">
      <div className="space-y-8">
        {[...letters.entries()].map(([letter, group], g) => (
          <section
            key={letter}
            id={`letter-${letter}`}
            aria-label={`Names starting with ${letter}`}
            className="scroll-mt-4"
          >
            <div className="flex items-baseline gap-3 border-b border-line pb-1">
              <h4 className="font-display text-3xl text-ink-heading">{letter}</h4>
              <span className="text-xs text-ink-muted">{group.length}</span>
            </div>
            <ul className="mt-4 grid gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
              {group.map((p, i) => (
                <motion.li
                  key={p.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(g * 0.04 + i * 0.03, 0.6) }}
                  className="pt-3"
                >
                  <Link
                    href={access.profile(p.id)}
                    className="group relative block rounded-md rounded-tl-none border border-line bg-paper p-4 no-underline transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card"
                  >
                    {/* The file tab, with the patient ID. */}
                    <span className="absolute -top-3 -left-px h-3 rounded-t-sm border border-b-0 border-line bg-paper px-2 font-mono text-[10px] leading-3 text-ink-muted transition-colors group-hover:bg-accent-soft group-hover:text-accent-text">
                      {p.patient_id}
                    </span>
                    <span className="flex items-center gap-3">
                      <PatientAvatar name={p.full_name} photoUrl={p.photo_url} className="size-10" />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-lg leading-tight text-ink-heading">
                          {p.full_name}
                        </span>
                        <span className="block text-xs text-ink-body">
                          {ageGender(p)}
                          {p.city ? `, ${p.city}` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-2 border-t border-line-soft pt-2 text-xs">
                      <span className="font-mono text-ink-body">{p.phone}</span>
                      <span className="text-ink-muted">{registered(p)}</span>
                    </span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <nav
        aria-label="Jump to a letter"
        className="sticky top-0 flex h-fit flex-col items-center gap-0.5 self-start pt-2"
      >
        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) =>
          letters.has(letter) ? (
            <button
              key={letter}
              type="button"
              onClick={() => jump(letter)}
              className="grid size-6 place-items-center rounded-pill text-[11px] font-medium text-ink-heading transition-colors hover:bg-accent-soft hover:text-accent-text"
            >
              {letter}
            </button>
          ) : (
            <span
              key={letter}
              aria-hidden
              className="grid size-6 place-items-center text-[11px] text-ink-muted/50"
            >
              {letter}
            </span>
          ),
        )}
      </nav>
    </div>
  );
}

/* ---------------------------------------------------------------- B: the register over time */

export function OptionTimeline({ patients }: { patients: PatientRow[] }) {
  const access = usePatientAccess();
  const today = clinicToday();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(`${today}T12:00:00+05:30`);
    d.setMonth(d.getMonth() - (11 - i), 15);
    return month.format(d);
  });
  const byMonth = new Map(months.map((m) => [m, [] as PatientRow[]]));
  const earlier: PatientRow[] = [];
  for (const p of [...patients].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const list = byMonth.get(ym(p.created_at));
    if (list) list.push(p);
    else earlier.push(p);
  }
  const [chosen, setChosen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(4, ...[...byMonth.values()].map((l) => l.length));
  const shown = chosen
    ? [[chosen, byMonth.get(chosen) ?? []] as const]
    : [...[...byMonth.entries()].reverse().filter(([, l]) => l.length)];
  const label = (m: string) => monthName.format(new Date(`${m}-15T12:00:00+05:30`));

  return (
    <div>
      <p className="font-display text-2xl text-ink-heading">
        {patients.length} patients on the register.{" "}
        {(() => {
          const now = byMonth.get(months[11])?.length ?? 0;
          const before = byMonth.get(months[10])?.length ?? 0;
          const last = label(months[10]).split(" ")[0];
          return now
            ? `${now} joined this month so far, ${before} in ${last}.`
            : `None yet this month; ${before} joined in ${last}.`;
        })()}
      </p>
      <div className="mt-5 flex items-end gap-2" onPointerLeave={() => setHover(null)}>
        {months.map((m, i) => {
          const list = byMonth.get(m) ?? [];
          return (
            <button
              key={m}
              type="button"
              aria-pressed={chosen === m}
              aria-label={`${label(m)}: ${list.length} registered`}
              onClick={() => setChosen(chosen === m ? null : m)}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 rounded-sm px-0.5 pt-1 pb-1.5 transition-colors hover:bg-subtle",
                chosen === m && "bg-subtle",
              )}
            >
              <span
                className="flex flex-col-reverse items-center gap-1"
                style={{ height: `${max * 0.875}rem` }}
              >
                {list.map((p, k) => (
                  <span
                    key={p.id}
                    onPointerEnter={() => setHover(`${p.full_name}, ${p.patient_id}: ${registered(p)}`)}
                    className="size-2.5 shrink-0 rounded-pill bg-chart-1 motion-safe:animate-cell-in dark:bg-chart-1/70"
                    style={{ animationDelay: `${i * 40 + k * 30}ms` }}
                  />
                ))}
              </span>
              <span
                className={cn(
                  "text-[11px]",
                  chosen === m ? "font-medium text-ink-heading" : "text-ink-muted",
                )}
              >
                {monthShort.format(new Date(`${m}-15T12:00:00+05:30`))}
              </span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-2 h-5 text-sm text-ink-body">
        {hover ??
          (chosen
            ? `${label(chosen)}. Choose it again to see every month.`
            : "Each dot is one patient. Choose a month to read it.")}
      </p>

      <div className="mt-6 space-y-6">
        {shown.map(([m, list]) => (
          <section key={m}>
            <div className="flex items-baseline justify-between border-b border-line pb-1">
              <h4 className="font-display text-xl text-ink-heading">{label(m)}</h4>
              <span className="text-xs text-ink-muted">{list.length} registered</span>
            </div>
            <ul className="divide-y divide-line-soft">
              {list.map((p) => (
                <li key={p.id}>
                  <Link
                    href={access.profile(p.id)}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-sm px-1 py-2.5 no-underline hover:bg-subtle sm:grid-cols-[2.25rem_minmax(0,1.4fr)_8rem_7rem_7rem]"
                  >
                    <PatientAvatar name={p.full_name} photoUrl={p.photo_url} className="size-9" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink-heading">
                        {p.full_name}
                      </span>
                      <span className="block font-mono text-[11px] text-ink-muted">{p.patient_id}</span>
                    </span>
                    <span className="text-sm text-ink-body max-sm:hidden">{ageGender(p)}</span>
                    <span className="font-mono text-xs text-ink-body max-sm:hidden">{p.phone}</span>
                    <span className="text-right text-xs text-ink-muted">
                      {new Date(p.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        timeZone: CLINIC_TIME_ZONE,
                      })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!chosen && earlier.length ? (
          <p className="text-sm text-ink-muted">And {earlier.length} registered before that.</p>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- C: find first */

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-accent-soft px-0.5 text-accent-text">
        {text.slice(at, at + term.length)}
      </mark>
      {text.slice(at + term.length)}
    </>
  );
}

export function OptionFind({ patients }: { patients: PatientRow[] }) {
  const access = usePatientAccess();
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [cursor, setCursor] = useState(0);
  const t = term.trim();
  const results = useMemo(() => {
    if (!t) return [];
    const q = t.toLowerCase();
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.patient_id.toLowerCase().includes(q) ||
        p.phone.includes(q),
    );
  }, [patients, t]);
  const latest = [...patients].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((c) => Math.min(c + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (event.key === "Enter" && results[cursor]) router.push(access.profile(results[cursor].id));
  };

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Find a patient by name, patient ID or phone</span>
        <SearchIcon aria-hidden className="absolute top-1/2 left-5 size-6 -translate-y-1/2 text-ink-muted" />
        <input
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setCursor(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Find a patient: name, ID or phone"
          className="h-16 w-full rounded-pill border border-line-strong bg-subtle pr-6 pl-14 font-display text-2xl text-ink-heading outline-none placeholder:text-ink-muted focus-visible:shadow-[var(--focus-ring)]"
        />
      </label>

      {t ? (
        <div className="mt-4">
          <p className="text-sm text-ink-muted">
            {results.length
              ? `${results.length} found. Arrow keys to choose, Enter to open.`
              : "Nobody matches. Try part of the name, the ID or the phone."}
          </p>
          <ul className="mt-2 divide-y divide-line-soft">
            {results.slice(0, 8).map((p, i) => (
              <li key={p.id}>
                <Link
                  href={access.profile(p.id)}
                  onPointerEnter={() => setCursor(i)}
                  className={cn(
                    "flex items-center gap-4 rounded-sm px-2 py-3 no-underline transition-colors",
                    i === cursor ? "bg-subtle" : "hover:bg-subtle",
                  )}
                >
                  <PatientAvatar name={p.full_name} photoUrl={p.photo_url} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg text-ink-heading">
                      <Highlight text={p.full_name} term={t} />
                    </span>
                    <span className="block text-xs text-ink-body">
                      <span className="font-mono">
                        <Highlight text={p.patient_id} term={t} />
                      </span>
                      , {ageGender(p)},{" "}
                      <span className="font-mono">
                        <Highlight text={p.phone} term={t} />
                      </span>
                    </span>
                  </span>
                  {i === cursor ? (
                    <span className="text-xs text-ink-muted max-sm:hidden">Enter to open</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-8">
          <p className="text-sm text-ink-muted">Registered most recently</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((p) => (
              <li key={p.id}>
                <Link
                  href={access.profile(p.id)}
                  className="flex items-center gap-3 rounded-md border border-line bg-paper px-3 py-2.5 no-underline transition-colors hover:bg-subtle"
                >
                  <PatientAvatar name={p.full_name} photoUrl={p.photo_url} className="size-9" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink-heading">{p.full_name}</span>
                    <span className="block text-xs text-ink-muted">{registered(p)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-ink-muted">
            {patients.length} patients on the register. The full list, sorting and filters stay one click
            away.
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- page */

const OPTIONS = [
  {
    key: "A",
    title: "Card index",
    idea: "Index cards with a file tab (the patient ID), letter dividers, and an A-Z rail that jumps to a letter.",
  },
  {
    key: "B",
    title: "The register over time",
    idea: "Twelve months of registrations, one dot per patient; choose a month; the list grouped by month.",
  },
  {
    key: "C",
    title: "Find first",
    idea: "One large search that finds as you type, and the latest registrations as quick links.",
  },
];

export function PatientsLab() {
  const query = useQuery<PatientRow[]>({
    queryKey: ["patients", "lab-300"],
    queryFn: async ({ signal }) => {
      const all: PatientRow[] = [];
      for (let page = 1; page <= 3; page++) {
        const data = await api.get<Paginated<PatientRow>>("/api/patients/", {
          params: { page_size: 100, page },
          signal,
        });
        all.push(...data.results);
        if (!data.next) break;
      }
      return all;
    },
  });
  return (
    <div className="space-y-16 pb-20">
      <div>
        <h2 className="font-display text-3xl text-ink-heading">Patients</h2>
        <p className="mt-1 max-w-xl text-sm text-ink-body">
          Three directions, with your real patients as the admin sees them. Reception and doctors keep their
          extra facts (last visit, allergy) in whichever is chosen.
        </p>
      </div>
      {!query.data ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : (
        OPTIONS.map((option) => (
          <section key={option.key} aria-labelledby={`pat-${option.key}`}>
            <h3 id={`pat-${option.key}`} className="font-sans text-sm font-medium text-ink-heading">
              {option.key}. {option.title}
              <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
            </h3>
            <div className="mt-4 max-h-[44rem] overflow-y-auto rounded-lg border border-line bg-card p-6 shadow-highlight">
              {option.key === "A" ? (
                <OptionCardIndex patients={query.data} />
              ) : option.key === "B" ? (
                <OptionTimeline patients={query.data} />
              ) : (
                <OptionFind patients={query.data} />
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
