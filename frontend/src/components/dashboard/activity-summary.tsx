"use client";

/**
 * ActivitySummary: the admin dashboard's "Recent activity" (last 24 hours). The few entries worth a
 * look (deletions, downloads, staff-account and settings changes) are shown in full, newest first,
 * each with an icon, who, what and when; everything routine (sign-ins, opened records, everyday
 * changes) is folded into an hour-by-hour strip and one sentence. Pointing at an hour reads it out.
 * Data: GET /api/audit-logs/summary/ (counted in Django, a fixed number of queries), refreshed every
 * minute. Rows rise in once and the bars grow from the baseline (off for reduced motion).
 * Replaces the list of raw audit rows; design record in docs/design/README.md ("Recent activity").
 */
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { ArrowIcon } from "@/components/fx/animated-icons";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type ApiError } from "@/lib/api";
import { describeFlagged, personName, type ActivitySummary as Summary } from "@/lib/audit/activity";
import { CLINIC_TIME_ZONE, clinicToday } from "@/lib/patients/format";

const time = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const hourOnly = new Intl.DateTimeFormat("en-IN", { hour: "numeric", timeZone: CLINIC_TIME_ZONE });
const day = new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TIME_ZONE }); // yyyy-mm-dd
const weekday = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  timeZone: CLINIC_TIME_ZONE,
});

const lower = (text: string) => text.replace(/\s/g, " ").toLowerCase();

/** "10:41 am" today, "Yesterday, 10:41 pm", or "Sat 29, 10:41 pm". */
function when(iso: string): string {
  const at = new Date(iso);
  const today = clinicToday();
  const date = day.format(at);
  const clock = lower(time.format(at));
  if (date === today) return clock;
  const yesterday = new Date(`${today}T12:00:00+05:30`);
  yesterday.setDate(yesterday.getDate() - 1);
  return date === day.format(yesterday) ? `Yesterday, ${clock}` : `${weekday.format(at)}, ${clock}`;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function routineSentence(totals: Summary["totals"]): string {
  if (!totals.sign_ins && !totals.opened && !totals.changes)
    return "No routine activity in the last 24 hours.";
  return `${count(totals.people, "person", "people")} signed in ${count(totals.sign_ins, "time")}, opened ${count(
    totals.opened,
    "record",
  )} and made ${count(totals.changes, "everyday change")}.`;
}

function hourSentence(hour: Summary["routine"][number]): string {
  const parts = [
    hour.opened ? count(hour.opened, "record") + " opened" : null,
    hour.changes ? count(hour.changes, "change") : null,
    hour.sessions ? count(hour.sessions, "sign-in or out", "sign-ins and outs") : null,
  ].filter(Boolean);
  const label = lower(hourOnly.format(new Date(hour.hour)));
  return `${label}: ${parts.length ? parts.join(", ") : "nothing"}.`;
}

export function ActivitySummary() {
  const { user } = useAuth();
  const [hovered, setHovered] = useState<number | null>(null);
  const query = useQuery<Summary, ApiError>({
    queryKey: ["audit-logs", "summary"],
    queryFn: ({ signal }) => api.get("/api/audit-logs/summary/", { signal }),
    refetchInterval: 60_000,
  });

  if (query.isPending)
    return (
      <div className="mt-4 space-y-2" aria-busy="true">
        <Skeleton className="h-14 rounded-md" />
        <Skeleton className="h-14 rounded-md" />
        <Skeleton className="mt-6 h-16 rounded-md" />
      </div>
    );
  if (query.isError)
    return (
      <p className="mt-4 text-sm text-status-urgent-text">
        Couldn&apos;t load the activity: {query.error.detail}
      </p>
    );

  const { flagged, flagged_total: flaggedTotal, routine, totals } = query.data;
  const max = Math.max(1, ...routine.map((h) => h.opened + h.changes + h.sessions));
  const more = flaggedTotal - flagged.length;

  return (
    <div className="mt-4 flex flex-1 flex-col">
      <h3 className="font-sans text-sm text-ink-muted">Worth a look</h3>
      {flagged.length ? (
        <ol className="mt-3 space-y-2">
          {flagged.map((entry, i) => {
            const { text, icon: Icon, about } = describeFlagged(entry);
            return (
              <motion.li
                key={entry.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 rounded-md border border-line bg-paper px-3 py-3 sm:gap-4 sm:px-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-pill bg-clay-tint text-clay-text">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-sm text-ink-body">
                  <span className="font-medium text-ink-heading">{personName(entry, user.id)}</span> {text}
                  {about ? (
                    <span className="font-mono text-xs whitespace-nowrap text-ink-muted"> {about}</span>
                  ) : null}
                  {/* On a phone the time goes under the sentence, so the sentence keeps the width. */}
                  <span className="mt-0.5 block font-mono text-xs text-ink-muted sm:hidden">
                    {when(entry.timestamp)}
                  </span>
                </span>
                <span className="shrink-0 text-right font-mono text-xs text-ink-muted max-sm:hidden">
                  {when(entry.timestamp)}
                </span>
              </motion.li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-3 rounded-md border border-dashed border-line-strong px-4 py-5 text-sm text-ink-body">
          Nothing unusual in the last 24 hours: no deletions, downloads, or changes to staff accounts or
          settings.
        </p>
      )}
      {more > 0 ? (
        <Link
          href="/admin/audit-log"
          className="mt-2 inline-flex w-fit items-center gap-1 text-sm text-clay-text hover:text-clay-text"
        >
          {count(more, "more entry", "more entries")} worth a look in the audit log <ArrowIcon />
        </Link>
      ) : null}

      <h3 className="mt-8 font-sans text-sm text-ink-muted">Everything else, last 24 hours</h3>
      <div className="mt-3 flex h-16 items-end gap-[3px]" onPointerLeave={() => setHovered(null)}>
        {routine.map((hour, i) => {
          const quiet = hour.opened + hour.sessions;
          const total = quiet + hour.changes;
          return (
            <span
              key={hour.hour}
              aria-hidden
              className="flex h-full flex-1 flex-col justify-end gap-px"
              onPointerEnter={() => setHovered(i)}
            >
              {total ? (
                <>
                  {quiet ? (
                    <span
                      className={`origin-bottom rounded-t-[3px] transition-colors motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both] ${hovered === i ? "bg-chart-1/50" : "bg-chart-1/30"}`}
                      style={{ height: `${(quiet / max) * 100}%`, animationDelay: `${i * 15}ms` }}
                    />
                  ) : null}
                  {hour.changes ? (
                    <span
                      className="origin-bottom rounded-[3px] bg-chart-1 motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both] dark:bg-chart-1/60"
                      style={{ height: `${(hour.changes / max) * 100}%`, animationDelay: `${i * 15}ms` }}
                    />
                  ) : null}
                </>
              ) : (
                <span className={hovered === i ? "h-0.5 bg-ink-muted" : "h-px bg-line-strong"} />
              )}
            </span>
          );
        })}
      </div>
      <p aria-hidden className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-muted">
        <span>{lower(hourOnly.format(new Date(routine[0]?.hour ?? query.data.from)))}</span>
        <span>now</span>
      </p>
      <p aria-live="polite" className="mt-3 text-sm text-ink-body">
        {hovered !== null && routine[hovered] ? hourSentence(routine[hovered]) : routineSentence(totals)}
      </p>
      <p className="mt-1 flex gap-4 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[2px] bg-chart-1" /> Changes
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[2px] bg-chart-1/30" /> Sign-ins and opened records
        </span>
      </p>
    </div>
  );
}
