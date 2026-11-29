"use client";

/** The patient's prescriptions, each with its medicines and a PDF download. */
import { PillIcon } from "lucide-react";

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/patients/format";
import { medicineLine } from "@/lib/prescriptions/rx";

import { DownloadPrescription } from "./download-prescription";
import { PortalPage } from "./portal-page";
import { usePortalPrescriptions } from "./use-portal";

export function PortalPrescriptions() {
  const prescriptions = usePortalPrescriptions();
  return (
    <PortalPage title="Prescriptions" intro="Download a copy to show at the pharmacy.">
      {prescriptions.isPending ? (
        <Skeleton className="h-40 rounded-lg" />
      ) : prescriptions.isError ? (
        <p className="text-sm text-status-urgent-text">{prescriptions.error.detail}</p>
      ) : !prescriptions.data.length ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PillIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>No prescriptions yet</EmptyTitle>
            <EmptyDescription>Medicines your doctor prescribes will be listed here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="space-y-3">
          {prescriptions.data.map((rx) => (
            <li key={rx.id} className="space-y-3 rounded-lg border border-line bg-card p-5 shadow-highlight">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-ink-heading">{formatDate(rx.date)}</h2>
                  <p className="text-sm text-ink-muted">
                    {rx.doctor_name}
                    {rx.diagnoses.length ? ` · ${rx.diagnoses.join(", ")}` : ""}
                  </p>
                </div>
                <DownloadPrescription url={rx.pdf_url} date={rx.date} />
              </div>
              <ol className="list-decimal space-y-0.5 pl-5 text-sm text-ink-body">
                {rx.items.map((item, i) => (
                  <li key={i}>{medicineLine(item)}</li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      )}
    </PortalPage>
  );
}
