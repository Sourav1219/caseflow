"use client";

/** A visit laid out as a clinical record. Drawn on screen and, with `forPrint`, on paper (without the
 * private notes). */
import type { ReactNode } from "react";

import { formatDate, GENDERS, labelOf, SEVERITIES } from "@/lib/patients/format";
import type { ClinicSettings, Patient } from "@/lib/patients/types";
import {
  examinationFacts,
  historyFacts,
  planFacts,
  presentIllnessFacts,
  systemsFacts,
  vitalFacts,
} from "@/lib/visits/facts";
import { readExamination, type VisitDetail, type VisitHistory } from "@/lib/visits/types";

import { BodyFigures } from "./body-map";
import {
  ComplaintsContent,
  DiagnosesContent,
  Facts,
  MedicinesContent,
  Nothing,
  PrivateNotes,
} from "./sections";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="case-part grid gap-x-6 gap-y-2 border-t border-line py-4 sm:grid-cols-[11rem_minmax(0,1fr)] print:grid-cols-[9rem_minmax(0,1fr)]">
      <h3 className="font-display text-lg leading-snug text-ink-heading">{title}</h3>
      <div className="min-w-0 space-y-2 text-sm text-ink-body">{children}</div>
    </section>
  );
}

export function CaseSheet({
  visit,
  patient,
  clinic,
  forPrint = false,
}: {
  visit: VisitDetail;
  patient: Patient | undefined;
  clinic: ClinicSettings | undefined;
  forPrint?: boolean;
}) {
  const brief = visit.patient_detail;
  const vitals = vitalFacts(visit);
  const illness = presentIllnessFacts(visit);
  const systems = systemsFacts(visit);
  const points = readExamination(visit.examination).body_map;
  const history = visit.history_snapshot as VisitHistory | null;
  const short = visit.follow_up_form; // a follow-up doesn't repeat the parts it didn't ask about
  const allergies = patient?.allergies ?? [];

  return (
    <article className="case-sheet">
      <header className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div>
          <p className="font-display text-2xl text-ink-heading">{clinic?.name ?? "CaseFlow Clinic"}</p>
          {clinic?.address ? (
            <p className="text-xs whitespace-pre-line text-ink-muted">{clinic.address}</p>
          ) : null}
          {clinic?.phone ? <p className="text-xs text-ink-muted">{clinic.phone}</p> : null}
        </div>
        <div className="text-right text-sm">
          <p className="font-medium text-ink-heading">
            {visit.visit_type === "FOLLOW_UP" ? "Follow-up visit" : "New visit"}
          </p>
          <p>{formatDate(visit.started_at ?? visit.created_at)}</p>
          <p className="text-ink-muted">{visit.doctor_name}</p>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 border-t border-line-strong py-4 text-sm sm:grid-cols-4 print:grid-cols-4">
        {[
          ["Patient", brief.full_name],
          ["Patient ID", brief.patient_id],
          ["Age and sex", `${brief.age} y · ${labelOf(GENDERS, brief.gender)}`],
          ["Phone", patient?.phone ?? "–"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="font-medium text-ink-heading">{value}</dd>
          </div>
        ))}
      </dl>
      <p
        className={
          allergies.length
            ? "mb-4 rounded-md bg-status-urgent-bg px-3 py-2 text-sm font-medium text-status-urgent-text"
            : "mb-4 text-sm text-ink-muted"
        }
      >
        {allergies.length
          ? `Allergies: ${allergies
              .map((a) => `${a.substance} (${labelOf(SEVERITIES, a.severity ?? "MILD").toLowerCase()})`)
              .join(", ")}`
          : "No known allergies"}
      </p>

      <Part title="Vitals">
        {vitals.length ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
            {vitals.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ink-muted">{label}</dt>
                <dd className="font-mono text-ink-heading">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Nothing />
        )}
      </Part>
      <Part title={visit.complaint_progress?.length ? "Progress and complaints" : "Chief complaints"}>
        <ComplaintsContent visit={visit} />
      </Part>
      {short && !illness.length ? null : (
        <Part title="Present illness">
          <Facts facts={illness} />
          {points.length ? <BodyFigures points={points} /> : null}
        </Part>
      )}
      {short && !history ? null : (
        <Part title="Past, family and social history">
          {history ? (
            <Facts facts={historyFacts(history)} />
          ) : (
            <p className="text-ink-muted">Not reviewed in this visit.</p>
          )}
        </Part>
      )}
      {short && !systems.length ? null : (
        <Part title="Review of systems">
          <Facts facts={systems} />
        </Part>
      )}
      <Part title="Examination">
        <Facts facts={examinationFacts(visit)} />
      </Part>
      <Part title="Diagnosis">
        <DiagnosesContent visit={visit} />
      </Part>
      <Part title="Prescription">
        <MedicinesContent visit={visit} />
      </Part>
      <Part title="Plan">
        <Facts facts={planFacts(visit)} />
        {forPrint ? null : <PrivateNotes visit={visit} />}
      </Part>

      {forPrint ? (
        <footer className="mt-12 flex justify-end">
          <p className="min-w-56 border-t border-line-strong pt-2 text-center text-sm">{visit.doctor_name}</p>
        </footer>
      ) : null}
    </article>
  );
}
