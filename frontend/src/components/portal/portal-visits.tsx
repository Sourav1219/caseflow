"use client";

/** The patient's past visits as a simple timeline. */
import { ClipboardListIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/patients/format";
import { medicineLine } from "@/lib/prescriptions/rx";

import { DownloadPrescription } from "./download-prescription";
import { PortalPage } from "./portal-page";
import { usePortalPrescriptions, usePortalVisits } from "./use-portal";

export function PortalVisits() {
  const visits = usePortalVisits();
  const prescriptions = usePortalPrescriptions();
  const pdfFor = (id: number | null) => prescriptions.data?.find((p) => p.id === id);

  return (
    <PortalPage title="My visits" intro="What the doctor found and advised at each visit, newest first.">
      {visits.isPending ? (
        <Skeleton className="h-48 rounded-lg" />
      ) : visits.isError ? (
        <p className="text-sm text-status-urgent-text">{visits.error.detail}</p>
      ) : !visits.data.length ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardListIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>No visits yet</EmptyTitle>
            <EmptyDescription>After your consultation, its summary appears here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-line pl-5 sm:pl-7">
          {visits.data.map((visit) => {
            const prescription = pdfFor(visit.prescription_id);
            return (
              <li key={visit.id} className="relative">
                <span
                  aria-hidden
                  className="absolute top-6 -left-[27px] size-3 rounded-full border-2 border-accent-text bg-paper sm:-left-[35px]"
                />
                <article className="space-y-3 rounded-lg border border-line bg-card p-5 shadow-highlight">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-display text-2xl text-ink-heading">{formatDate(visit.date)}</h2>
                    <span className="text-sm text-ink-muted">{visit.doctor_name}</span>
                    <Badge variant="secondary" className="ml-auto">
                      {visit.visit_type === "FOLLOW_UP" ? "Follow-up" : "New visit"}
                    </Badge>
                  </div>
                  {visit.complaints.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {visit.complaints.map((c) => (
                        <Badge key={c} variant="outline">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <dl className="space-y-2 text-sm">
                    {[
                      ["Diagnosis", visit.diagnoses.map((d) => d.description).join(", ")],
                      ["Advice", visit.advice],
                      ["Tests advised", visit.investigations_advised],
                      ["Follow-up", visit.follow_up_date ? formatDate(visit.follow_up_date) : ""],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => (
                        <div key={label} className="grid gap-0.5 sm:grid-cols-[8rem_1fr]">
                          <dt className="text-ink-muted">{label}</dt>
                          <dd className="whitespace-pre-line text-ink-body">{value}</dd>
                        </div>
                      ))}
                    {visit.medicines.length ? (
                      <div className="grid gap-0.5 sm:grid-cols-[8rem_1fr]">
                        <dt className="text-ink-muted">Medicines</dt>
                        <dd>
                          <ul className="space-y-0.5 text-ink-body">
                            {visit.medicines.map((m, i) => (
                              <li key={i}>{medicineLine(m)}</li>
                            ))}
                          </ul>
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {prescription ? (
                    <DownloadPrescription
                      url={prescription.pdf_url}
                      date={visit.date}
                      label="Prescription PDF"
                    />
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </PortalPage>
  );
}
