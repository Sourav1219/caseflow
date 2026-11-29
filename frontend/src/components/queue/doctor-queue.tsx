"use client";

/** The doctor's queue for today: the patient being seen pinned on top, then those waiting in token
 * order, with one large "Call next" that starts the next consultation and opens the case. */
import { CheckIcon, HeartPulseIcon, MegaphoneIcon, StethoscopeIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useMoveAppointment, useQueue } from "@/components/appointments/use-booking";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { hhmm, type QueueEntry } from "@/lib/appointments/booking";

import { WaitTime } from "./wait-time";

export function DoctorQueue() {
  const router = useRouter();
  const queue = useQueue();
  const move = useMoveAppointment();

  if (queue.isPending) return <Skeleton className="mx-auto h-96 max-w-3xl rounded-lg" />;
  if (queue.isError) return <p className="text-sm text-status-urgent-text">{queue.error.detail}</p>;
  const { waiting, in_consultation: current, booked, done } = queue.data;
  const next = waiting[0];

  const call = (entry: QueueEntry) =>
    move.mutate(
      { id: entry.id, to: "IN_CONSULTATION" },
      {
        onSuccess: (appointment) =>
          appointment.visit_id && router.push(`/doctor/visits/${appointment.visit_id}`),
      },
    );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {current.map((entry) => (
        <section
          key={entry.id}
          aria-label="Now seeing"
          className="flex flex-wrap items-center gap-4 rounded-lg border border-accent-text/40 bg-accent-soft p-5"
        >
          <span className="grid size-14 place-items-center rounded-md bg-card font-mono text-2xl text-ink-heading">
            {entry.token_number}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-accent-text uppercase">Now seeing</p>
            <p className="truncate font-display text-2xl text-ink-heading">{entry.patient_name}</p>
            <p className="text-sm text-ink-body">
              For <WaitTime since={entry.consultation_started_at} className="font-mono" />
              {entry.reason ? ` · ${entry.reason}` : ""}
            </p>
          </div>
          {entry.visit_id ? (
            <Button asChild>
              <Link href={`/doctor/visits/${entry.visit_id}`}>
                <StethoscopeIcon /> Open case
              </Link>
            </Button>
          ) : null}
        </section>
      ))}

      <div className="flex flex-col items-center gap-2 rounded-lg border border-line bg-card p-6 text-center shadow-highlight">
        <Button
          size="lg"
          className="h-14 w-full max-w-sm text-base"
          disabled={!next}
          loading={move.isPending}
          onClick={() => next && call(next)}
        >
          <MegaphoneIcon /> {next ? `Call next: ${next.patient_name}` : "Nobody waiting"}
        </Button>
        <p className="text-sm text-ink-muted">
          {waiting.length} waiting · {booked.length} still to arrive · {done.length} seen today
        </p>
      </div>

      {waiting.length ? (
        <ol aria-label="Waiting" className="space-y-2">
          {waiting.map((entry, index) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-card p-3 shadow-highlight"
            >
              <span className="grid size-10 place-items-center rounded-md bg-subtle font-mono text-lg text-ink-heading">
                {entry.token_number}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink-heading">{entry.patient_name}</p>
                <p className="truncate text-xs text-ink-muted">
                  Waiting <WaitTime since={entry.waiting_since} className="font-mono text-ink-body" />
                  {entry.reason ? ` · ${entry.reason}` : ""}
                </p>
              </div>
              {entry.vitals_done ? (
                <Badge variant="success">
                  <CheckIcon /> Vitals
                </Badge>
              ) : (
                <Badge variant="warning">
                  <HeartPulseIcon /> No vitals
                </Badge>
              )}
              {index > 0 ? (
                <Button size="sm" variant="ghost" disabled={move.isPending} onClick={() => call(entry)}>
                  Call now
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : current.length ? null : (
        <Empty className="rounded-lg border border-line bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <StethoscopeIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>No one is waiting</EmptyTitle>
            <EmptyDescription>
              {booked.length
                ? `Next booking at ${hhmm(booked[0].start_time)}: ${booked[0].patient_name}.`
                : "Patients appear here once reception checks them in."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <p className="text-center text-xs text-ink-muted">Updates every 15 seconds.</p>
    </div>
  );
}
