"use client";

/** A patient who arrived without booking: choose them and a doctor; they're checked in at once with
 * the next token. */
import { UserRoundPlusIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PatientPicker } from "@/components/appointments/patient-picker";
import { useDoctors, useRefreshBookings } from "@/components/appointments/use-booking";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/visits/fields";
import { api, isApiError } from "@/lib/api";
import type { Appointment } from "@/lib/appointments/booking";
import type { PatientRow } from "@/lib/patients/types";

export function WalkInButton({ defaultDoctor }: { defaultDoctor?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <UserRoundPlusIcon /> Walk-in
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Walk-in</DialogTitle>
            <DialogDescription>Checked in now, with the next token.</DialogDescription>
          </DialogHeader>
          {open ? <WalkInForm defaultDoctor={defaultDoctor} onDone={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function WalkInForm({ defaultDoctor, onDone }: { defaultDoctor?: number; onDone: () => void }) {
  const doctors = useDoctors();
  const refresh = useRefreshBookings();
  const [patient, setPatient] = useState<PatientRow | null>(null);
  const [doctor, setDoctor] = useState(defaultDoctor ? String(defaultDoctor) : "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = doctor || (doctors.data?.length === 1 ? String(doctors.data[0].id) : "");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!patient || !chosen) return setError("Choose the patient and the doctor.");
    setBusy(true);
    try {
      const created = await api.post<Appointment>("/api/appointments/walk-in/", {
        patient: patient.id,
        doctor: Number(chosen),
        reason: reason.trim(),
      });
      await refresh();
      toast.success(`${created.patient_name} checked in, token ${created.token_number}.`);
      onDone();
    } catch (failure) {
      setError(
        isApiError(failure) ? (failure.fieldError("patient") ?? failure.detail) : "Couldn't check in.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Patient</Label>
        <PatientPicker value={patient} onChange={(next) => (setPatient(next), setError(""))} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="walk-in-doctor">Doctor</Label>
        <NativeSelect
          id="walk-in-doctor"
          value={chosen}
          onChange={(event) => setDoctor(event.target.value)}
          className="w-full"
        >
          <option value="">Choose a doctor</option>
          {doctors.data?.map((d) => (
            <option key={d.id} value={d.id}>
              Dr. {d.full_name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="walk-in-reason">Reason (optional)</Label>
        <Input
          id="walk-in-reason"
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-status-urgent-text">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" loading={busy} disabled={!patient || !chosen}>
        Check in
      </Button>
    </form>
  );
}
