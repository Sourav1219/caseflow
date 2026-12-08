"use client";

/**
 * Admin: the audit trail (read-only) as a day book. Entries read as sentences ("Dr. Mehta opened a
 * patient record PCT-2026-0009") under day headings, newest first; back-to-back repeats by the same
 * person within half an hour fold into one line ("You signed in 9 times, since 10:53 pm") that opens
 * in place; entries worth a look (deletions, downloads, staff-account and settings changes) are
 * marked in clay. Choosing an entry opens it in words: who, which record and patient, what changed,
 * the device and IP address. Filters: user, patient ID, action, dates and "Only worth a look"
 * (`?flagged=true`, decided in Django); 50 entries a page. Nothing here can be changed or deleted.
 * Wording: `lib/audit/activity.ts`. Design record: docs/design/README.md ("Audit log", option A).
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon, ScrollTextIcon, SearchIcon, XIcon } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounced } from "@/hooks/use-debounced";
import { api, type ApiError } from "@/lib/api";
import {
  RECORD_NAME,
  describeEntry,
  detailLines,
  deviceName,
  entryAbout,
  personName,
  roleName,
  type AuditEntry,
  type Meaning,
} from "@/lib/audit/activity";
import { CLINIC_TIME_ZONE, clinicToday } from "@/lib/patients/format";
import type { Paginated } from "@/lib/patients/types";
import { cn } from "@/lib/utils";
import type { components } from "@/types/api";

type Action = components["schemas"]["ActionEnum"];

const PAGE_SIZE = 50;
const ALL = "all";
const ACTIONS: { value: Action; label: string }[] = [
  { value: "LOGIN", label: "Sign-ins" },
  { value: "LOGOUT", label: "Sign-outs" },
  { value: "VIEW", label: "Opened records" },
  { value: "CREATE", label: "Added" },
  { value: "UPDATE", label: "Changed" },
  { value: "DELETE", label: "Deleted" },
  { value: "EXPORT", label: "Downloaded" },
];

const time = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const day = new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TIME_ZONE }); // yyyy-mm-dd
const longDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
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
const clock = (iso: string) => time.format(new Date(iso)).replace(/\s/g, " ").toLowerCase();

function dayHeading(date: string): string {
  const today = clinicToday();
  const yesterday = day.format(new Date(new Date(`${today}T12:00:00+05:30`).getTime() - 86_400_000));
  if (date === today) return "Today";
  if (date === yesterday) return "Yesterday";
  return longDay.format(new Date(`${date}T12:00:00+05:30`));
}

interface Entry {
  row: AuditEntry;
  meaning: Meaning;
  who: string;
}

/** Back-to-back entries by the same person of the same kind within half an hour, newest first. */
function fold(entries: Entry[]): Entry[][] {
  const out: Entry[][] = [];
  for (const entry of entries) {
    const group = out[out.length - 1];
    const prev = group?.[group.length - 1];
    if (
      group &&
      prev &&
      prev.row.user === entry.row.user &&
      prev.meaning.key === entry.meaning.key &&
      entry.meaning.kind !== "attention" &&
      Date.parse(prev.row.timestamp) - Date.parse(entry.row.timestamp) < 30 * 60_000
    )
      group.push(entry);
    else out.push([entry]);
  }
  return out;
}

function Mark({ entry }: { entry: Entry }) {
  if (entry.meaning.kind === "attention")
    return (
      <span
        role="img"
        aria-label="Worth a look"
        className="mt-1.5 size-2 shrink-0 rotate-45 rounded-[2px] bg-clay"
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "mt-1.5 size-2 shrink-0 rounded-pill",
        entry.meaning.kind === "work" ? "bg-chart-1" : "bg-line-strong",
      )}
    />
  );
}

function Sentence({ entry, count = 1 }: { entry: Entry; count?: number }) {
  const about = count === 1 ? entryAbout(entry.row) : null;
  return (
    <span className="min-w-0 flex-1 text-sm leading-snug">
      <span className="font-medium text-ink-heading">{entry.who}</span>{" "}
      <span className={entry.meaning.kind === "attention" ? "text-clay-text" : "text-ink-body"}>
        {count > 1 ? entry.meaning.many(count) : entry.meaning.one}
      </span>
      {about ? <span className="font-mono text-xs whitespace-nowrap text-ink-muted"> {about}</span> : null}
    </span>
  );
}

function EntrySheet({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const row = entry?.row;
  const facts: [string, string, boolean?][] = row
    ? [
        [
          "Who",
          `${entry.who}${row.role ? `, ${roleName(row.role).toLowerCase()}` : ""}${row.username ? ` (${row.username})` : ""}`,
        ],
        [
          "Record",
          `${RECORD_NAME[row.model_name] ?? (row.model_name || "None")}${row.object_id ? `, number ${row.object_id}` : ""}`,
        ],
        ["Patient", row.patient_code || "None", Boolean(row.patient_code)],
        ...detailLines(row).map((line): [string, string] => ["Details", line]),
        ["Device", deviceName(row.user_agent)],
        ["IP address", row.ip_address ?? "Unknown", Boolean(row.ip_address)],
      ]
    : [];
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto">
        {entry && row ? (
          <>
            <SheetHeader>
              <SheetTitle className="font-display text-2xl leading-tight">
                {entry.who} {entry.meaning.one}
              </SheetTitle>
              <SheetDescription>{full.format(new Date(row.timestamp))}</SheetDescription>
            </SheetHeader>
            <dl className="divide-y divide-line-soft px-4 text-sm">
              {facts.map(([label, value, mono], i) => (
                <div key={`${label}-${i}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-2.5">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className={cn("min-w-0 break-words text-ink-heading", mono && "font-mono")}>{value}</dd>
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

function DayBook({ entries, onOpen }: { entries: Entry[]; onOpen: (entry: Entry) => void }) {
  const [unfolded, setUnfolded] = useState<number | null>(null);
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const date = day.format(new Date(entry.row.timestamp));
    days.set(date, [...(days.get(date) ?? []), entry]);
  }
  return (
    <div className="space-y-8">
      {[...days.entries()].map(([date, own]) => {
        const flagged = own.filter((entry) => entry.meaning.kind === "attention").length;
        return (
          <section key={date} aria-label={dayHeading(date)}>
            <header className="sticky top-16 z-10 flex items-baseline justify-between gap-3 border-b border-line bg-card py-2">
              <h2 className="font-display text-xl text-ink-heading">{dayHeading(date)}</h2>
              {flagged ? <span className="text-xs text-clay-text">{flagged} worth a look</span> : null}
            </header>
            <ol className="divide-y divide-line-soft">
              {fold(own).map((group) => {
                const first = group[0];
                const many = group.length > 1;
                const open = unfolded === first.row.id;
                return (
                  <li key={first.row.id}>
                    <button
                      type="button"
                      aria-expanded={many ? open : undefined}
                      onClick={() => (many ? setUnfolded(open ? null : first.row.id) : onOpen(first))}
                      className="flex w-full items-start gap-3 rounded-sm px-1 py-2.5 text-left transition-colors outline-none hover:bg-subtle focus-visible:shadow-[var(--focus-ring)]"
                    >
                      <span className="w-[4.5rem] shrink-0 pt-px font-mono text-xs text-ink-muted">
                        {clock(first.row.timestamp)}
                      </span>
                      <Mark entry={first} />
                      <Sentence entry={first} count={group.length} />
                      {many ? (
                        <span className="flex shrink-0 items-center gap-1 pt-px text-xs text-ink-muted">
                          <span className="max-sm:hidden">
                            since {clock(group[group.length - 1].row.timestamp)}
                          </span>
                          <ChevronRightIcon
                            aria-hidden
                            className={cn("size-3.5 transition-transform duration-200", open && "rotate-90")}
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
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="mb-2 ml-[5.75rem] overflow-hidden border-l border-line pl-3 max-sm:ml-4"
                      >
                        {group.map((entry) => (
                          <li key={entry.row.id}>
                            <button
                              type="button"
                              onClick={() => onOpen(entry)}
                              className="flex w-full gap-3 rounded-sm px-1 py-1 text-left outline-none hover:bg-subtle focus-visible:shadow-[var(--focus-ring)]"
                            >
                              <span className="w-[4.5rem] shrink-0 font-mono text-xs text-ink-muted">
                                {clock(entry.row.timestamp)}
                              </span>
                              <Sentence entry={entry} />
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

export function AuditLogPage() {
  const { user } = useAuth();
  const [username, setUsername] = useState("");
  const [patient, setPatient] = useState("");
  const [action, setAction] = useState<string>(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<Entry | null>(null);
  const typed = useDebounced({ username: username.trim(), patient: patient.trim() }, 300);

  const params = {
    username: typed.username,
    patient_code: typed.patient,
    action: action === ALL ? "" : action,
    date_after: from,
    date_before: to,
    flagged: flaggedOnly ? "true" : "",
    page,
    page_size: PAGE_SIZE,
  };
  const query = useQuery<Paginated<AuditEntry>, ApiError>({
    queryKey: ["audit-logs", params],
    queryFn: ({ signal }) => api.get("/api/audit-logs/", { params, signal }),
    placeholderData: keepPreviousData,
  });
  const rows = query.data?.results ?? [];
  const entries: Entry[] = rows.map((row) => ({
    row,
    meaning: describeEntry(row),
    who: personName(row, user.id),
  }));
  const total = query.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(username || patient || action !== ALL || from || to || flaggedOnly);
  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };
  const clear = () => {
    setUsername("");
    setPatient("");
    setAction(ALL);
    setFrom("");
    setTo("");
    setFlaggedOnly(false);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filters" className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-44 flex-1">
          <SearchIcon
            aria-hidden
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            aria-label="User"
            placeholder="User (username)"
            value={username}
            onChange={(event) => reset(setUsername)(event.target.value)}
            className="pl-10"
          />
        </div>
        <Input
          aria-label="Patient ID"
          placeholder="Patient ID"
          value={patient}
          onChange={(event) => reset(setPatient)(event.target.value)}
          className="w-40 font-mono"
        />
        <Select value={action} onValueChange={reset(setAction)}>
          <SelectTrigger aria-label="Action" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Every action</SelectItem>
            {ACTIONS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          From
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => reset(setFrom)(event.target.value)}
            className="w-40"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          To
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => reset(setTo)(event.target.value)}
            className="w-40"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={flaggedOnly}
          onClick={() => reset(setFlaggedOnly)(!flaggedOnly)}
          className={cn(
            "flex h-9 items-center gap-2 rounded-pill border px-4 text-xs font-medium transition-colors outline-none focus-visible:shadow-[var(--focus-ring)]",
            flaggedOnly
              ? "border-clay bg-clay-tint text-clay-text"
              : "border-line bg-card text-ink-muted hover:text-ink-heading",
          )}
        >
          <span aria-hidden className="size-2 rotate-45 rounded-[2px] bg-clay" /> Only worth a look
        </button>
        {filtered ? (
          <Button variant="ghost" size="sm" onClick={clear}>
            <XIcon /> Clear filters
          </Button>
        ) : null}
        <span className="ml-auto text-xs text-ink-muted">
          {query.data ? `${total} entr${total === 1 ? "y" : "ies"}${filtered ? " match" : ""}` : ""}
        </span>
      </div>

      {query.isError ? (
        <Empty className="rounded-lg border border-line bg-card">
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load the audit log</EmptyTitle>
            <EmptyDescription>{query.error.detail}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : query.isPending ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : rows.length === 0 ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScrollTextIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>
              {flaggedOnly ? "Nothing worth a look" : filtered ? "No entries match" : "Nothing recorded yet"}
            </EmptyTitle>
            <EmptyDescription>
              {flaggedOnly
                ? "No deletions, downloads, or changes to staff accounts or settings for these filters."
                : filtered
                  ? "Try other filters, or clear them."
                  : "Sign-ins, opened records and changes will appear here."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className={cn(
            "rounded-lg border border-line bg-card px-4 pt-2 pb-4 shadow-highlight sm:px-6",
            query.isPlaceholderData && "opacity-60 transition-opacity",
          )}
          aria-busy={query.isFetching}
        >
          <DayBook entries={entries} onOpen={setOpened} />
        </div>
      )}

      {total > PAGE_SIZE ? (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm text-ink-muted">
          <span>
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <span className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeftIcon /> Newer
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Older <ChevronRightIcon />
            </Button>
          </span>
        </nav>
      ) : null}

      <EntrySheet entry={opened} onClose={() => setOpened(null)} />
    </div>
  );
}
