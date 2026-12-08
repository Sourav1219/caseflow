"use client";

/**
 * The live contents of the dashboard cards (they replace the Phase 6 placeholders). Each card fetches
 * its own small list and shows a skeleton, an error line or a calm empty line. Lists are short (5-6
 * rows) and link to the page that has the rest.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { WaitTime } from "@/components/queue/wait-time";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useDrafts } from "@/components/visits/use-visit";
import { api, type ApiError } from "@/lib/api";
import {
  addDays,
  dayLabel,
  hhmm,
  STATUS_LABEL,
  STATUS_VARIANT,
  type Appointment,
  type QueueEntry,
} from "@/lib/appointments/booking";
import { ROLE_HOME } from "@/lib/auth/roles";
import { clinicToday, formatDate } from "@/lib/patients/format";
import type { Paginated, PatientRow, ClinicSettings } from "@/lib/patients/types";
import type { Staff } from "@/lib/staff/types";
import { WEEKDAYS } from "@/lib/appointments/booking";

interface Row {
  key: string | number;
  href?: string;
  primary: ReactNode;
  secondary?: ReactNode;
  trailing?: ReactNode;
}

function Rows({
  rows,
  pending,
  error,
  empty,
}: {
  rows: Row[];
  pending: boolean;
  error?: ApiError | null;
  empty: string;
}) {
  if (pending)
    return (
      <div className="mt-4 space-y-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-12 rounded-md" />
        ))}
      </div>
    );
  if (error)
    return <p className="mt-4 text-sm text-status-urgent-text">Couldn&apos;t load this: {error.detail}</p>;
  if (!rows.length) return <p className="mt-4 flex-1 py-6 text-center text-sm text-ink-muted">{empty}</p>;
  return (
    <ul className="mt-3 divide-y divide-line-soft">
      {rows.map((row) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink-heading">{row.primary}</span>
              {row.secondary ? (
                <span className="block truncate text-xs text-ink-muted">{row.secondary}</span>
              ) : null}
            </span>
            {row.trailing ? <span className="shrink-0 text-right text-xs">{row.trailing}</span> : null}
          </>
        );
        return (
          <li key={row.key}>
            {row.href ? (
              <Link
                href={row.href}
                className="-mx-2 flex items-center gap-3 rounded-sm px-2 py-2.5 text-inherit hover:bg-subtle hover:text-inherit"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-3 py-2.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Who is waiting (and, for doctors, who is with them now), longest wait first. */
export function WaitingList({
  entries,
  pending,
  error,
  patientHref,
}: {
  entries: QueueEntry[];
  pending: boolean;
  error?: ApiError | null;
  patientHref: (id: number) => string;
}) {
  return (
    <Rows
      pending={pending}
      error={error}
      empty="Nobody is waiting right now."
      rows={entries.slice(0, 6).map((entry) => ({
        key: entry.id,
        href: patientHref(entry.patient),
        primary: (
          <>
            <span className="mr-2 font-mono text-xs text-ink-muted">#{entry.token_number ?? "–"}</span>
            {entry.patient_name}
          </>
        ),
        secondary: `${entry.patient_code} · ${entry.doctor_name}${entry.vitals_done ? " · vitals done" : ""}`,
        trailing:
          entry.status === "IN_CONSULTATION" ? (
            <Badge variant="success">In consultation</Badge>
          ) : (
            <WaitTime since={entry.waiting_since} className="font-mono text-ink-body" />
          ),
      }))}
    />
  );
}

export function DraftsList() {
  const drafts = useDrafts();
  return (
    <Rows
      pending={drafts.isPending}
      error={drafts.error}
      empty="No unfinished case notes."
      rows={(drafts.data ?? []).slice(0, 3).map((draft) => ({
        key: draft.id,
        href: `/doctor/visits/${draft.id}`,
        primary: draft.patient.full_name,
        secondary: `${draft.patient.patient_id} · started ${formatDate(draft.created_at)}`,
        trailing: draft.visit_type === "FOLLOW_UP" ? <Badge variant="secondary">Follow-up</Badge> : null,
      }))}
    />
  );
}

/** Requested and confirmed bookings from today on (a doctor gets their own). */
export function UpcomingAppointments({ days = 7, mine = false }: { days?: number; mine?: boolean }) {
  const { user, role } = useAuth();
  const today = clinicToday();
  const params = {
    date_after: today,
    date_before: addDays(today, days),
    status__in: "REQUESTED,CONFIRMED",
    doctor: mine ? user.id : undefined,
    page_size: 6,
  };
  const query = useQuery<Paginated<Appointment>, ApiError>({
    queryKey: ["appointments", "dashboard", params],
    queryFn: ({ signal }) => api.get("/api/appointments/", { params, signal }),
  });
  const home = ROLE_HOME[role];
  return (
    <Rows
      pending={query.isPending}
      error={query.error}
      empty={`No bookings in the next ${days} days.`}
      rows={(query.data?.results ?? []).map((appointment) => ({
        key: appointment.id,
        href: `${home}/patients/${appointment.patient}`,
        primary: appointment.patient_name,
        secondary: `${appointment.date === today ? "Today" : dayLabel(appointment.date)} at ${hhmm(appointment.start_time)}${
          mine ? "" : ` · ${appointment.doctor_name}`
        }`,
        trailing: appointment.status ? (
          <Badge variant={STATUS_VARIANT[appointment.status]}>{STATUS_LABEL[appointment.status]}</Badge>
        ) : null,
      }))}
    />
  );
}

export function NewPatients() {
  const { role } = useAuth();
  const params = { created_after: addDays(clinicToday(), -6), ordering: "-created_at", page_size: 5 };
  const query = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patients", "dashboard-new", params],
    queryFn: ({ signal }) => api.get("/api/patients/", { params, signal }),
  });
  return (
    <>
      {query.data ? (
        <p className="mt-1 text-sm text-ink-muted">
          <span className="font-display text-2xl text-ink-heading">{query.data.count}</span> registered in the
          last 7 days
        </p>
      ) : null}
      <Rows
        pending={query.isPending}
        error={query.error}
        empty="Nobody registered this week yet."
        rows={(query.data?.results ?? []).map((patient) => ({
          key: patient.id,
          href: `${ROLE_HOME[role]}/patients/${patient.id}`,
          primary: patient.full_name,
          secondary: `${patient.patient_id} · ${formatDate(patient.created_at)}`,
        }))}
      />
    </>
  );
}

export function StaffSummary() {
  const query = useQuery<Paginated<Staff>, ApiError>({
    queryKey: ["staff", "dashboard"],
    queryFn: ({ signal }) => api.get("/api/staff/", { params: { page_size: 100 }, signal }),
  });
  const staff = query.data?.results ?? [];
  const count = (role: string) => staff.filter((person) => person.role === role && person.is_active).length;
  if (query.isPending) return <Skeleton className="mt-4 h-16 rounded-md" />;
  if (query.isError) return <p className="mt-4 text-sm text-status-urgent-text">{query.error.detail}</p>;
  return (
    <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
      {[
        ["Doctors", count("DOCTOR")],
        ["Reception", count("RECEPTIONIST")],
        ["Inactive", staff.filter((person) => !person.is_active).length],
      ].map(([label, value]) => (
        <div key={label} className="rounded-md bg-subtle px-2 py-3">
          <dd className="font-display text-2xl text-ink-heading">{value}</dd>
          <dt className="text-xs text-ink-muted">{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function ClinicSummary() {
  const query = useQuery<ClinicSettings, ApiError>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get("/api/clinic-settings/"),
  });
  if (query.isPending) return <Skeleton className="mt-4 h-16 rounded-md" />;
  if (query.isError) return <p className="mt-4 text-sm text-status-urgent-text">{query.error.detail}</p>;
  const settings = query.data;
  const days = (settings.working_days ?? []) as number[];
  return (
    <dl className="mt-3 space-y-1.5 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-ink-muted">Name</dt>
        <dd className="truncate text-ink-heading">{settings.name}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-ink-muted">Hours</dt>
        <dd className="font-mono text-ink-heading">
          {hhmm(settings.open_time)}–{hhmm(settings.close_time)}
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-ink-muted">Days</dt>
        <dd className="text-right text-ink-heading">
          {days.map((day) => WEEKDAYS[day]?.slice(0, 3)).join(", ")}
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-ink-muted">Slots</dt>
        <dd className="text-ink-heading">{settings.slot_minutes} min</dd>
      </div>
    </dl>
  );
}
