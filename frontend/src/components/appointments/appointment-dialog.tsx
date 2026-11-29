"use client";

/** One booking: who, when, status, and the next steps the desk can take (confirm, check in, cancel,
 * no show). Cancelling and "no show" ask once more. */
import { CalendarCheckIcon, CircleSlashIcon, LogInIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  dayLabel,
  hhmm,
  STATUS_LABEL,
  STATUS_VARIANT,
  TRANSITIONS,
  type Appointment,
  type AppointmentStatus,
} from "@/lib/appointments/booking";
import { usePatientAccess } from "@/lib/patients/access";
import { clinicToday } from "@/lib/patients/format";

import { useMoveAppointment } from "./use-booking";

const ACTIONS: Partial<Record<AppointmentStatus, { label: string; icon: typeof XIcon; confirm?: string }>> = {
  CONFIRMED: { label: "Confirm", icon: CalendarCheckIcon },
  CHECKED_IN: { label: "Check in", icon: LogInIcon },
  CANCELLED: {
    label: "Cancel booking",
    icon: XIcon,
    confirm: "Cancel this booking? The slot becomes free again.",
  },
  NO_SHOW: { label: "No show", icon: CircleSlashIcon, confirm: "Mark as no show?" },
};

const SOURCE = { WALK_IN: "Walk-in", PHONE: "Phone", PORTAL: "Patient portal" } as const;

export function AppointmentDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={appointment !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {appointment ? <Details key={appointment.id} appointment={appointment} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Details({ appointment, onDone }: { appointment: Appointment; onDone: () => void }) {
  const access = usePatientAccess();
  const move = useMoveAppointment();
  const [asking, setAsking] = useState<AppointmentStatus | null>(null);
  const status = appointment.status ?? "REQUESTED";
  const today = clinicToday();
  // The server refuses these on other days too; don't offer them.
  const next = TRANSITIONS[status].filter(
    (to) =>
      to in ACTIONS &&
      !(to === "CHECKED_IN" && appointment.date !== today) &&
      !(to === "NO_SHOW" && appointment.date > today),
  );

  const go = (to: AppointmentStatus) =>
    move.mutate({ id: appointment.id, to }, { onSuccess: () => onDone() });

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">{appointment.patient_name}</DialogTitle>
        <DialogDescription className="font-mono">{appointment.patient_code}</DialogDescription>
      </DialogHeader>
      <dl className="divide-y divide-line-soft text-sm">
        {[
          ["When", `${dayLabel(appointment.date, "EEEE d MMM")} · ${hhmm(appointment.start_time)}`],
          ["Doctor", appointment.doctor_name],
          ["Token", appointment.token_number ? String(appointment.token_number) : "Given when confirmed"],
          ["Booked by", SOURCE[appointment.source ?? "PHONE"]],
          ["Reason", appointment.reason || "–"],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right text-ink-heading">{value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 py-2">
          <dt className="text-ink-muted">Status</dt>
          <dd>
            <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>
          </dd>
        </div>
      </dl>

      {asking ? (
        <div
          role="alert"
          className="space-y-3 rounded-md bg-status-urgent-bg p-3 text-sm text-status-urgent-text"
        >
          <p>{ACTIONS[asking]?.confirm}</p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
              Keep it
            </Button>
            <Button size="sm" variant="destructive" loading={move.isPending} onClick={() => go(asking)}>
              {ACTIONS[asking]?.label}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild size="sm" variant="ghost" className="mr-auto">
            <Link href={access.profile(appointment.patient)}>Open profile</Link>
          </Button>
          {next.map((to) => {
            const action = ACTIONS[to]!;
            const Icon = action.icon;
            return (
              <Button
                key={to}
                size="sm"
                variant={action.confirm ? "outline" : "default"}
                loading={move.isPending && move.variables?.to === to}
                onClick={() => (action.confirm ? setAsking(to) : go(to))}
              >
                <Icon /> {action.label}
              </Button>
            );
          })}
        </div>
      )}
    </>
  );
}
