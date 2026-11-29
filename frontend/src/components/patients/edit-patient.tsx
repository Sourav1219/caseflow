"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { PageSkeleton } from "@/components/shell/shell-skeleton";
import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import type { Patient } from "@/lib/patients/types";

import { PatientForm } from "./patient-form";
import { PatientLoadError, usePatient } from "./use-patient";

export function EditPatient({ id }: { id: number }) {
  const access = usePatientAccess();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = usePatient(id);

  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <PatientLoadError error={query.error} />;
  const patient = query.data;

  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl">
        Edit {patient.full_name}{" "}
        <span className="font-mono text-sm text-ink-muted">{patient.patient_id}</span>
      </h2>
      <PatientForm
        // A newer copy of the record starts the form again from it.
        key={patient.updated_at}
        patient={patient}
        submitLabel="Save changes"
        cancelHref={access.profile(id)}
        onSubmit={async (body) => {
          const saved = await api.patch<Patient>(`/api/patients/${id}/`, body);
          queryClient.setQueryData(["patient", id], saved);
          void queryClient.invalidateQueries({ queryKey: ["patients"] });
          toast.success("Patient details saved.");
          router.push(access.profile(id));
        }}
      />
    </div>
  );
}
