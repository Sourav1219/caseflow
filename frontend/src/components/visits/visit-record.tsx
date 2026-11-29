"use client";

/** The read-only record of one visit, with Print. The paper copy is rendered straight into <body> and
 * exists only when printing (see the print rules in globals.css), always in the light theme. */
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, GitCompareArrowsIcon, PillIcon, PrinterIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";

import { PatientLoadError, usePatient } from "@/components/patients/use-patient";
import { PrescriptionDialog } from "@/components/prescriptions/prescription-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/hooks/use-mounted";
import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import type { ClinicSettings } from "@/lib/patients/types";

import { CaseSheet } from "./case-sheet";
import { useVisit } from "./use-visit";

export function VisitRecord({ id }: { id: number }) {
  const access = usePatientAccess();
  const mounted = useMounted();
  const [showPrescription, setShowPrescription] = useState(false);
  const visit = useVisit(id);
  const patient = usePatient(visit.data?.patient ?? 0);
  const clinic = useQuery({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get<ClinicSettings>("/api/clinic-settings/"),
  });

  if (visit.isPending) return <Skeleton className="mx-auto h-96 max-w-4xl rounded-lg" />;
  if (visit.isError) return <PatientLoadError error={visit.error} />;
  const data = visit.data;
  const sheet = { visit: data, patient: patient.data, clinic: clinic.data };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href={`${access.profile(data.patient)}?tab=visits`}>
            <ArrowLeftIcon /> {data.patient_detail.full_name}
          </Link>
        </Button>
        {data.status === "COMPLETED" ? (
          <Badge variant="done">Completed · read-only</Badge>
        ) : (
          <Badge variant="warning">Draft · still being written</Badge>
        )}
        <div className="ml-auto flex gap-2">
          {data.previous_visit && data.status === "COMPLETED" ? (
            <Button asChild variant="outline" size="sm">
              <Link href={access.compare(data.patient, data.previous_visit, data.id)}>
                <GitCompareArrowsIcon /> Compare with previous
              </Link>
            </Button>
          ) : null}
          {data.prescription_id && data.prescription_items?.length && data.status === "COMPLETED" ? (
            <Button size="sm" variant="outline" onClick={() => setShowPrescription(true)}>
              <PillIcon /> Prescription
            </Button>
          ) : null}
          <Button size="sm" onClick={() => window.print()} disabled={patient.isPending}>
            <PrinterIcon /> Print case sheet
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5 shadow-highlight sm:p-8">
        <CaseSheet {...sheet} />
      </div>

      {data.prescription_id ? (
        <PrescriptionDialog
          open={showPrescription}
          onOpenChange={setShowPrescription}
          prescriptionId={data.prescription_id}
          patientId={data.patient}
        />
      ) : null}

      {mounted && !showPrescription
        ? createPortal(
            <div className="print-slip light bg-card text-ink-body">
              <CaseSheet {...sheet} forPrint />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
