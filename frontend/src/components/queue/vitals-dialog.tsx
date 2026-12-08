"use client";

/** Reception records a waiting patient's vitals (PUT /api/visits/{id}/vitals/); the doctor sees them
 * pre-filled in the case. Same fields, ranges and hints as the wizard. */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { MeasureField } from "@/components/visits/fields";
import { VITAL_INPUTS } from "@/components/visits/steps/vitals-step";
import { api, isApiError, type ApiError } from "@/lib/api";
import type { QueueEntry } from "@/lib/appointments/booking";
import type { Vitals } from "@/lib/patients/types";
import { computeBmi, VITAL_LIMITS, vitalErrors, vitalFlag } from "@/lib/visits/clinical";

import { useRefreshBookings } from "@/components/appointments/use-booking";

type Values = Record<(typeof VITAL_INPUTS)[number]["key"], string>;

export function VitalsDialog({ entry, onClose }: { entry: QueueEntry | null; onClose: () => void }) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Vitals · {entry?.patient_name}</DialogTitle>
          <DialogDescription>
            Token {entry?.token_number} · {entry?.doctor_name}. Leave a field empty if it wasn&apos;t
            measured.
          </DialogDescription>
        </DialogHeader>
        {entry?.visit_id ? (
          <VitalsForm key={entry.visit_id} visitId={entry.visit_id} onDone={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function VitalsForm({ visitId, onDone }: { visitId: number; onDone: () => void }) {
  const url = `/api/visits/${visitId}/vitals/`;
  const saved = useQuery<Vitals, ApiError>({
    queryKey: ["visit", visitId, "vitals"],
    queryFn: () => api.get<Vitals>(url),
    staleTime: 0,
    gcTime: 0,
  });
  if (saved.isPending) return <Skeleton className="h-56 w-full" />;
  if (saved.isError) return <p className="text-sm text-status-urgent-text">{saved.error.detail}</p>;
  return <Fields url={url} initial={saved.data} onDone={onDone} />;
}

function Fields({ url, initial, onDone }: { url: string; initial: Vitals; onDone: () => void }) {
  const refresh = useRefreshBookings();
  const [values, setValues] = useState<Values>(
    () =>
      Object.fromEntries(
        VITAL_INPUTS.map(({ key }) => [key, initial[key] == null ? "" : String(Number(initial[key]))]),
      ) as Values,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const errors = vitalErrors(values);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (Object.keys(errors).length) return; // shown under each field
    setBusy(true);
    try {
      await api.put(
        url,
        Object.fromEntries(
          VITAL_INPUTS.map((field) => {
            const raw = values[field.key].trim();
            return [field.key, raw === "" ? null : "int" in field ? Math.round(Number(raw)) : raw];
          }),
        ),
      );
      await refresh();
      toast.success("Vitals saved.");
      onDone();
    } catch (failure) {
      setError(isApiError(failure) ? failure.detail : "Couldn't save the vitals.");
    } finally {
      setBusy(false);
    }
  };

  const bmi = computeBmi(values.weight_kg, values.height_cm);
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid items-end gap-4 sm:grid-cols-2 md:grid-cols-4">
        {VITAL_INPUTS.map((field) => (
          <MeasureField
            key={field.key}
            id={`queue-vital-${field.key}`}
            label={field.label}
            unit={field.unit}
            step={"step" in field ? field.step : "1"}
            min={VITAL_LIMITS[field.key].min}
            max={VITAL_LIMITS[field.key].max}
            value={values[field.key]}
            onChange={(value) => setValues({ ...values, [field.key]: value })}
            flag={vitalFlag(field.key, values[field.key])}
            error={errors[field.key]}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          BMI <span className="font-mono text-ink-heading">{bmi ?? "–"}</span>
        </p>
        {error ? (
          <p role="alert" className="text-sm text-status-urgent-text">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={busy}>
          Save vitals
        </Button>
      </div>
    </form>
  );
}
