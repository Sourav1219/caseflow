"use client";

/** The patient's appointments: upcoming (cancel before checking in) and past. */
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, isApiError } from "@/lib/api";
import { dayLabel, hhmm, type PortalAppointment } from "@/lib/appointments/booking";
import { clinicToday } from "@/lib/patients/format";

import { PortalPage } from "./portal-page";
import { isUpcoming, PATIENT_STATUS, usePortalAppointments } from "./use-portal";

const VARIANT = {
  REQUESTED: "warning",
  CONFIRMED: "success",
  CHECKED_IN: "success",
  IN_CONSULTATION: "success",
  COMPLETED: "done",
  CANCELLED: "outline",
  NO_SHOW: "outline",
} as const;

export function PortalAppointments() {
  const appointments = usePortalAppointments();
  const [cancelling, setCancelling] = useState<PortalAppointment | null>(null);
  const today = clinicToday();
  const all = appointments.data ?? [];
  const upcoming = all.filter((a) => isUpcoming(a, today)).reverse(); // soonest first
  const past = all.filter((a) => !isUpcoming(a, today));

  return (
    <PortalPage
      title="My appointments"
      action={
        <Button asChild>
          <Link href="/portal/book">
            <CalendarPlusIcon /> Book appointment
          </Link>
        </Button>
      }
    >
      {appointments.isPending ? (
        <Skeleton className="h-40 rounded-lg" />
      ) : appointments.isError ? (
        <p className="text-sm text-status-urgent-text">{appointments.error.detail}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="font-display text-xl text-ink-heading">Upcoming</h2>
            {upcoming.length ? (
              <ul className="space-y-2">
                {upcoming.map((a) => (
                  <Row
                    key={a.id}
                    appointment={a}
                    onCancel={a.can_cancel ? () => setCancelling(a) : undefined}
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-line bg-card p-5 text-sm text-ink-muted">
                Nothing booked. Need to see a doctor? Book an appointment.
              </p>
            )}
          </section>
          {past.length ? (
            <section className="space-y-3">
              <h2 className="font-display text-xl text-ink-heading">Past and cancelled</h2>
              <ul className="space-y-2">
                {past.map((a) => (
                  <Row key={a.id} appointment={a} />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
      <CancelDialog appointment={cancelling} onClose={() => setCancelling(null)} />
    </PortalPage>
  );
}

function Row({ appointment: a, onCancel }: { appointment: PortalAppointment; onCancel?: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card p-4 shadow-highlight">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink-heading">
          {dayLabel(a.date, "EEEE d MMMM")} · <span className="font-mono">{hhmm(a.start_time)}</span>
        </p>
        <p className="text-sm text-ink-muted">
          {a.doctor_name}
          {a.reason ? ` · ${a.reason}` : ""}
        </p>
      </div>
      <Badge variant={VARIANT[a.status]}>{PATIENT_STATUS[a.status]}</Badge>
      {a.token_number && a.status !== "CANCELLED" ? (
        <Badge variant="secondary">Token {a.token_number}</Badge>
      ) : null}
      {onCancel ? (
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
    </li>
  );
}

function CancelDialog({
  appointment,
  onClose,
}: {
  appointment: PortalAppointment | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (!appointment) return;
    setBusy(true);
    try {
      await api.post(`/api/portal/appointments/${appointment.id}/cancel/`);
      await queryClient.invalidateQueries({ queryKey: ["portal", "appointments"] });
      toast.success("Appointment cancelled.");
      onClose();
    } catch (error) {
      toast.error(isApiError(error) ? error.detail : "It couldn't be cancelled. Please call the clinic.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog open={appointment !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
          <AlertDialogDescription>
            {appointment
              ? `${appointment.doctor_name}, ${dayLabel(appointment.date, "EEEE d MMMM")} at ${hhmm(appointment.start_time)}. The time becomes free for someone else.`
              : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(event) => {
              event.preventDefault();
              void cancel();
            }}
          >
            {busy ? "Cancelling…" : "Cancel appointment"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
