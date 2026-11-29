"use client";

/** Read-only pieces of a visit, shared by the review step, the visit record and the case sheet. */
import { LockIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { medicineLine } from "@/lib/prescriptions/rx";
import { PROGRESS_STATUSES } from "@/lib/visits/clinical";
import { complaintDuration, vitalFacts, type Fact } from "@/lib/visits/facts";
import type { ProgressStatus, VisitDetail } from "@/lib/visits/types";

export const Nothing = () => <p className="text-ink-muted">Nothing recorded.</p>;

export function Facts({ facts }: { facts: Fact[] }) {
  if (!facts.length) return <Nothing />;
  return (
    <div className="space-y-1">
      {facts.map(([label, value]) => (
        <p key={label} className="break-words">
          <span className="text-ink-muted">{label}: </span>
          {value}
        </p>
      ))}
    </div>
  );
}

export function VitalsLine({ visit }: { visit: VisitDetail }) {
  const facts = vitalFacts(visit);
  if (!facts.length) return <Nothing />;
  return (
    <p className="font-mono text-[13px]">{facts.map(([label, value]) => `${label} ${value}`).join(" · ")}</p>
  );
}

const STATUS_VARIANT = {
  IMPROVED: "success",
  RESOLVED: "success",
  SAME: "secondary",
  WORSE: "urgent",
  NEW: "default",
} as const;

export function ProgressBadge({ status }: { status: ProgressStatus }) {
  const label = PROGRESS_STATUSES.find((option) => option.value === status)?.label ?? "New";
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>;
}

/** Chief complaints; on a follow-up, first how each earlier complaint has changed. */
export function ComplaintsContent({ visit }: { visit: VisitDetail }) {
  const progress = visit.complaint_progress ?? [];
  const complaints = visit.chief_complaints ?? [];
  if (!progress.length && !complaints.length) return <Nothing />;
  return (
    <div className="space-y-3">
      {progress.length ? (
        <ul className="space-y-1.5">
          {progress.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2">
              <span className="text-ink-heading">{item.complaint_text}</span>
              <ProgressBadge status={item.status} />
              {item.note ? <span className="text-ink-muted">{item.note}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {complaints.length ? (
        <div>
          {progress.length ? <p className="mb-1 text-ink-muted">Also today:</p> : null}
          <ol className="list-decimal space-y-0.5 pl-5">
            {complaints.map((item) => (
              <li key={item.id}>
                {item.complaint} <span className="text-ink-muted">{complaintDuration(item)}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

export function DiagnosesContent({ visit }: { visit: VisitDetail }) {
  if (!visit.diagnoses?.length) return <p className="text-ink-muted">No diagnosis recorded.</p>;
  return (
    <ul className="space-y-1">
      {visit.diagnoses.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-2">
          <span className="text-ink-heading">{item.description}</span>
          {item.icd10_code ? (
            <span className="font-mono text-xs text-ink-muted">{item.icd10_code}</span>
          ) : null}
          <Badge variant={item.kind === "FINAL" ? "success" : "secondary"}>
            {item.kind === "FINAL" ? "Final" : "Provisional"}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function MedicinesContent({ visit }: { visit: VisitDetail }) {
  const items = visit.prescription_items ?? [];
  if (!items.length) return <p className="text-ink-muted">No medicines prescribed.</p>;
  return (
    <ol className="list-decimal space-y-0.5 pl-5">
      {items.map((item) => (
        <li key={item.id} className="break-words">
          {medicineLine(item)}
        </li>
      ))}
    </ol>
  );
}

/** Clinical team only (the server leaves the field out for everyone else). Never printed. */
export function PrivateNotes({ visit }: { visit: VisitDetail }) {
  if (!visit.doctor_private_notes) return null;
  return (
    <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2">
      <LockIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
      <span>
        <span className="text-ink-muted">Private notes (not visible to patient): </span>
        {visit.doctor_private_notes}
      </span>
    </p>
  );
}
