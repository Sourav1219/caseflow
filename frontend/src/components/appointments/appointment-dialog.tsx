"use client";

/** One booking: who, when, status, and the next steps the desk can take (confirm, check in, cancel,
 * no show, or reschedule to another free slot before the patient arrives). Cancelling and "no show"
 * ask once more. */
import { CalendarCheckIcon, CalendarClockIcon, CircleSlashIcon, LogInIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/auth/auth-provider";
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
import { addDays, BOOKING_MAX_DAYS } from "@/lib/validation";

import { useMoveAppointment, useReschedule, useSlots } from "./use-booking";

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
  const { role } = useAuth();
  const move = useMoveAppointment();
  const [asking, setAsking] = useState<AppointmentStatus | null>(null);
  const [moving, setMoving] = useState(false);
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
          // The admin gets no reasons from Django (medical context), so the row isn't shown at all.
          ...(role === "ADMIN" ? [] : [["Reason", appointment.reason || "–"]]),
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

      {moving ? (
        <Reschedule appointment={appointment} onCancel={() => setMoving(false)} onDone={onDone} />
      ) : asking ? (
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
          {/* Before arrival only, and walk-ins don't hold a slot (audit L02). */}
          {(status === "REQUESTED" || status === "CONFIRMED") && appointment.source !== "WALK_IN" ? (
            <Button size="sm" variant="outline" onClick={() => setMoving(true)}>
              <CalendarClockIcon /> Reschedule
            </Button>
          ) : null}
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

/** Pick a day, then one of the doctor's free slots that day; the booking moves there. */
function Reschedule({
  appointment,
  onCancel,
  onDone,
}: {
  appointment: Appointment;
  onCancel: () => void;
  onDone: () => void;
}) {
  const today = clinicToday();
  const [date, setDate] = useState(appointment.date < today ? today : appointment.date);
  const slots = useSlots(appointment.doctor, date);
  const reschedule = useReschedule();
  const choices = (slots.data ?? []).filter(
    (slot) => !(date === appointment.date && slot.start_time === appointment.start_time),
  );

  return (
    <div className="space-y-3 rounded-md bg-subtle p-3">
      <div className="space-y-1.5">
        <Label htmlFor={`move-date-${appointment.id}`}>New day</Label>
        <Input
          id={`move-date-${appointment.id}`}
          type="date"
          min={today}
          max={addDays(today, BOOKING_MAX_DAYS)}
          value={date}
          onChange={(event) => setDate(event.target.value || today)}
        />
      </div>
      <div role="group" aria-label="Free times" className="flex flex-wrap gap-1.5">
        {slots.isPending ? (
          <p className="text-sm text-ink-muted">Finding free times…</p>
        ) : choices.length ? (
          choices.map((slot) => (
            <Button
              key={slot.start_time}
              size="xs"
              variant="outline"
              className="font-mono"
              loading={reschedule.isPending && reschedule.variables?.start_time === slot.start_time}
              disabled={reschedule.isPending}
              onClick={() =>
                reschedule.mutate(
                  { id: appointment.id, date, start_time: slot.start_time },
                  { onSuccess: () => onDone() },
                )
              }
            >
              {hhmm(slot.start_time)}
            </Button>
          ))
        ) : (
          <p className="text-sm text-ink-muted">
            No free times with {appointment.doctor_name} on {dayLabel(date, "EEEE d MMM")}.
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Keep the current time
        </Button>
      </div>
    </div>
  );
}
