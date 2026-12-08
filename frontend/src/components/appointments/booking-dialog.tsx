"use client";

/** Book an empty slot from the day view: patient, reason, then a confirmed booking (phone). */
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { SessionExpiredDialog } from "@/components/auth/session-expired-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, isApiError } from "@/lib/api";
import { dayLabel, hhmm, type Appointment } from "@/lib/appointments/booking";
import type { PatientRow } from "@/lib/patients/types";

import { PatientPicker } from "./patient-picker";
import { useRefreshBookings } from "./use-booking";

export interface SlotChoice {
  doctor: number;
  doctorName: string;
  date: string;
  start: string;
}

export function BookingDialog({ slot, onClose }: { slot: SlotChoice | null; onClose: () => void }) {
  return (
    <Dialog open={slot !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {slot ? (
          <BookingForm key={`${slot.doctor}-${slot.date}-${slot.start}`} slot={slot} onDone={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BookingForm({ slot, onDone }: { slot: SlotChoice; onDone: () => void }) {
  const refresh = useRefreshBookings();
  const [patient, setPatient] = useState<PatientRow | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const book = (event: FormEvent) => {
    event.preventDefault();
    void send();
  };

  const send = async () => {
    if (!patient) return setError("Choose a patient first.");
    setBusy(true);
    setError("");
    try {
      const created = await api.post<Appointment>("/api/appointments/", {
        patient: patient.id,
        doctor: slot.doctor,
        date: slot.date,
        start_time: slot.start,
        status: "CONFIRMED",
        source: "PHONE",
        reason: reason.trim(),
      });
      await refresh();
      toast.success(`Booked ${created.patient_name}, token ${created.token_number}.`);
      onDone();
    } catch (failure) {
      // The session ended: the sign-in dialog takes over and books again afterwards (audit L05).
      if (isApiError(failure) && failure.status === 401) return;
      setError(isApiError(failure) ? (failure.fieldError("start_time") ?? failure.detail) : "Couldn't book.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SessionExpiredDialog onRestored={() => void send()} />
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">Book {hhmm(slot.start)}</DialogTitle>
        <DialogDescription>
          {slot.doctorName} · {dayLabel(slot.date, "EEEE d MMMM")}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={book} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Patient</Label>
          <PatientPicker value={patient} onChange={(next) => (setPatient(next), setError(""))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="booking-reason">Reason (optional)</Label>
          <Textarea
            id="booking-reason"
            maxLength={500}
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-status-urgent-text">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={busy} disabled={!patient}>
          Book and confirm
        </Button>
      </form>
    </>
  );
}
