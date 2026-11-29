"use client";

/**
 * Reception queue board for today: Booked (not arrived) → Waiting → In consultation → Done, for one
 * doctor or all. Refreshes every 15 s; a card glides to its new column when its status changes
 * (motion layout, 250 ms; instant for reduced motion). Wait times tick live.
 */
import { ActivityIcon, CheckIcon, HeartPulseIcon, LogInIcon } from "lucide-react";
import { LayoutGroup, MotionConfig, motion } from "motion/react";
import { useState } from "react";

import { useDoctors, useMoveAppointment, useQueue } from "@/components/appointments/use-booking";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hhmm, type QueueEntry } from "@/lib/appointments/booking";
import { cn } from "@/lib/utils";

import { VitalsDialog } from "./vitals-dialog";
import { WaitTime } from "./wait-time";
import { WalkInButton } from "./walk-in-dialog";

const COLUMNS = [
  { key: "booked", title: "Booked", hint: "Not arrived yet" },
  { key: "waiting", title: "Waiting", hint: "Checked in" },
  { key: "in_consultation", title: "In consultation", hint: "With the doctor" },
  { key: "done", title: "Done", hint: "Seen today" },
] as const;

export function QueueBoard() {
  const doctors = useDoctors();
  const [doctor, setDoctor] = useState<number | undefined>(undefined);
  const queue = useQueue(doctor);
  const move = useMoveAppointment();
  const [vitalsFor, setVitalsFor] = useState<QueueEntry | null>(null);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Doctor" className="flex flex-wrap gap-1.5">
            {[{ id: undefined, full_name: "All doctors" }, ...(doctors.data ?? [])].map((d) => (
              <button
                key={d.id ?? "all"}
                type="button"
                aria-pressed={doctor === d.id}
                onClick={() => setDoctor(d.id)}
                className={cn(
                  "h-9 rounded-pill border px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  doctor === d.id
                    ? "border-transparent bg-accent-soft font-medium text-accent-text"
                    : "border-line-strong bg-card text-ink-muted hover:bg-subtle",
                )}
              >
                {d.id ? `Dr. ${d.full_name}` : d.full_name}
              </button>
            ))}
          </div>
          <p className="ml-auto flex items-center gap-2 text-xs text-ink-muted" aria-live="polite">
            <ActivityIcon aria-hidden className={cn("size-3.5", queue.isFetching && "text-accent-text")} />
            Updates every 15 s
          </p>
          <WalkInButton defaultDoctor={doctor} />
        </div>

        {queue.isPending ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map((c) => (
              <Skeleton key={c.key} className="h-72 rounded-lg" />
            ))}
          </div>
        ) : queue.isError ? (
          <p className="text-sm text-status-urgent-text">{queue.error.detail}</p>
        ) : (
          <LayoutGroup>
            <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
              {COLUMNS.map((column) => {
                const entries = queue.data[column.key];
                return (
                  <section
                    key={column.key}
                    aria-labelledby={`queue-${column.key}`}
                    className="rounded-lg border border-line bg-mist/60 p-3"
                  >
                    <header className="mb-3 flex items-baseline justify-between gap-2 px-1">
                      <h2 id={`queue-${column.key}`} className="font-medium text-ink-heading">
                        {column.title}
                      </h2>
                      <span className="text-xs text-ink-muted">
                        {column.hint} · <span className="font-mono">{entries.length}</span>
                      </span>
                    </header>
                    <ul className="space-y-2">
                      {entries.map((entry) => (
                        <motion.li
                          key={entry.id}
                          layout
                          layoutId={`queue-card-${entry.id}`}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <QueueCard
                            entry={entry}
                            showDoctor={!doctor}
                            onVitals={() => setVitalsFor(entry)}
                            onCheckIn={() => move.mutate({ id: entry.id, to: "CHECKED_IN" })}
                            checkingIn={move.isPending && move.variables?.id === entry.id}
                          />
                        </motion.li>
                      ))}
                      {entries.length ? null : (
                        <li className="rounded-md border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-muted">
                          Nobody here
                        </li>
                      )}
                    </ul>
                  </section>
                );
              })}
            </div>
          </LayoutGroup>
        )}
        {queue.data && (queue.data.counts.requested || queue.data.counts.no_show) ? (
          <p className="text-xs text-ink-muted">
            Also today: {queue.data.counts.requested} portal request(s) to confirm on the Appointments page,{" "}
            {queue.data.counts.no_show} no-show(s).
          </p>
        ) : null}
        <VitalsDialog entry={vitalsFor} onClose={() => setVitalsFor(null)} />
      </div>
    </MotionConfig>
  );
}

function QueueCard({
  entry,
  showDoctor,
  onVitals,
  onCheckIn,
  checkingIn,
}: {
  entry: QueueEntry;
  showDoctor: boolean;
  onVitals: () => void;
  onCheckIn: () => void;
  checkingIn: boolean;
}) {
  return (
    <article className="rounded-md border border-line bg-card p-3 shadow-highlight">
      <div className="flex items-start gap-3">
        <span
          aria-label={entry.token_number ? `Token ${entry.token_number}` : "No token yet"}
          className="grid size-10 shrink-0 place-items-center rounded-md bg-subtle font-mono text-lg text-ink-heading"
        >
          {entry.token_number ?? "–"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink-heading">{entry.patient_name}</p>
          <p className="truncate text-xs text-ink-muted">
            <span className="font-mono">{entry.patient_code}</span>
            {showDoctor ? ` · ${entry.doctor_name}` : ""}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {entry.source === "WALK_IN" ? <Badge variant="outline">Walk-in</Badge> : null}
        {entry.status === "CONFIRMED" ? (
          <span className="text-ink-muted">Booked {hhmm(entry.start_time)}</span>
        ) : entry.status === "CHECKED_IN" ? (
          <span className="text-ink-body">
            Waiting <WaitTime since={entry.waiting_since} className="font-mono text-ink-heading" />
          </span>
        ) : entry.status === "IN_CONSULTATION" ? (
          <span className="text-ink-body">
            With doctor{" "}
            <WaitTime since={entry.consultation_started_at} className="font-mono text-ink-heading" />
          </span>
        ) : (
          <span className="text-ink-muted">Waited {entry.wait_minutes ?? 0} min</span>
        )}
        {entry.status !== "CONFIRMED" ? (
          entry.vitals_done ? (
            <Badge variant="success">
              <CheckIcon /> Vitals done
            </Badge>
          ) : (
            <Badge variant="warning">
              <HeartPulseIcon /> No vitals
            </Badge>
          )
        ) : null}
      </div>
      {entry.status === "CONFIRMED" ? (
        <Button size="sm" variant="outline" className="mt-3 w-full" loading={checkingIn} onClick={onCheckIn}>
          <LogInIcon /> Check in
        </Button>
      ) : entry.status === "CHECKED_IN" && entry.visit_id ? (
        <Button
          size="sm"
          variant={entry.vitals_done ? "ghost" : "outline"}
          className="mt-3 w-full"
          onClick={onVitals}
        >
          <HeartPulseIcon /> {entry.vitals_done ? "Edit vitals" : "Add vitals"}
        </Button>
      ) : null}
    </article>
  );
}
