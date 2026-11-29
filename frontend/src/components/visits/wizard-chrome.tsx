"use client";

/** The case wizard's stepper (vertical from lg, a scrolling row below) and the patient summary rail. */
import { CheckIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";

import { PatientAvatar } from "@/components/patients/patient-avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, GENDERS, labelOf, SEVERITIES } from "@/lib/patients/format";
import type { Patient } from "@/lib/patients/types";
import type { WizardStep } from "@/lib/visits/clinical";
import type { VisitDetail, VisitRow } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

interface StepperProps {
  /** The full wizard or the follow-up one; shown numbered by position. */
  steps: WizardStep[];
  current: number;
  done: Set<number>;
  attention: Map<number, string[]>;
  onJump: (step: number) => void;
  locked: boolean;
}

function Circle({ number, current, done }: { number: number; current: boolean; done: boolean }) {
  return (
    <span
      className={cn(
        "relative grid size-8 shrink-0 place-items-center rounded-full border font-mono text-xs transition-colors duration-200",
        current && "border-2 border-accent-text bg-card text-accent-text",
        !current && done && "border-transparent bg-accent-soft text-accent-text",
        !current && !done && "border-line-strong bg-card text-ink-muted",
      )}
    >
      {done && !current ? <CheckIcon className="size-4" /> : number}
    </span>
  );
}

export function Stepper({ steps, current, done, attention, onJump, locked }: StepperProps) {
  const progress =
    Math.max(
      0,
      steps.findIndex((step) => step.number === current),
    ) /
    (steps.length - 1);
  return (
    <>
      {/* lg and up: vertical, with a progress line that fills as you move on */}
      <nav aria-label="Case steps" className="sticky top-20 hidden self-start lg:block">
        <ol className="relative">
          <span aria-hidden className="absolute top-5 bottom-5 left-[15px] w-0.5 rounded-full bg-line" />
          <motion.span
            aria-hidden
            className="absolute top-5 bottom-5 left-[15px] w-0.5 origin-top rounded-full bg-accent-text"
            initial={false}
            animate={{ scaleY: progress }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          />
          {steps.map((step, index) => {
            const isCurrent = step.number === current;
            const isDone = done.has(step.number);
            const needs = attention.get(step.number);
            return (
              <li key={step.number} className="relative">
                <button
                  type="button"
                  disabled={locked}
                  aria-current={isCurrent ? "step" : undefined}
                  onClick={() => onJump(step.number)}
                  className="group flex w-full items-center gap-3 rounded-md py-2 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                >
                  {/* Opaque base: in dark mode the chip fill is translucent and the line would show through */}
                  <span className="shrink-0 rounded-full bg-card">
                    <Circle number={index + 1} current={isCurrent} done={isDone} />
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block truncate text-sm",
                        isCurrent
                          ? "font-medium text-ink-heading"
                          : "text-ink-body group-hover:text-ink-heading",
                      )}
                    >
                      {step.short}
                    </span>
                    {needs && !locked ? (
                      <span className="flex items-center gap-1 text-[11px] text-status-waiting-text">
                        <span className="size-1.5 rounded-full bg-status-waiting-text" /> Needs attention
                      </span>
                    ) : isDone ? (
                      <span className="text-[11px] text-ink-muted">Done</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Below lg: a scrolling row */}
      <nav aria-label="Case steps" className="-mx-1 overflow-x-auto pb-1 lg:hidden">
        <ol className="flex w-max gap-1.5 px-1">
          {steps.map((step, index) => {
            const isCurrent = step.number === current;
            const isDone = done.has(step.number);
            return (
              <li key={step.number}>
                <button
                  type="button"
                  disabled={locked}
                  aria-current={isCurrent ? "step" : undefined}
                  onClick={() => onJump(step.number)}
                  className={cn(
                    "flex h-9 items-center gap-2 rounded-pill border px-2.5 pr-3.5 text-xs whitespace-nowrap",
                    isCurrent
                      ? "border-accent-text bg-card text-ink-heading"
                      : "border-line bg-card text-ink-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-5 place-items-center rounded-full font-mono text-[10px]",
                      isDone ? "bg-accent-soft text-accent-text" : "bg-subtle",
                    )}
                  >
                    {isDone ? <CheckIcon className="size-3" /> : index + 1}
                  </span>
                  {step.short}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}

const startedAt = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(
        new Date(iso),
      )
    : null;

function Allergies({ patient }: { patient: Patient | undefined }) {
  if (!patient) return <Skeleton className="h-6 w-32" />;
  const allergies = patient.allergies ?? [];
  if (!allergies.length) return <p className="text-sm text-ink-muted">No known allergies</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {allergies.map((allergy) => (
        <li key={allergy.id}>
          <Badge variant="urgent">
            {allergy.substance} · {labelOf(SEVERITIES, allergy.severity ?? "MILD").toLowerCase()}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function SummaryRail({
  visit,
  patient,
  lastVisit,
  profileHref,
}: {
  visit: VisitDetail;
  patient: Patient | undefined;
  lastVisit: VisitRow | null | undefined;
  profileHref: string;
}) {
  const brief = visit.patient_detail;
  return (
    <aside aria-label="Patient summary" className="sticky top-20 hidden self-start xl:block">
      <div className="rounded-lg border border-line bg-card p-5 shadow-highlight">
        <div className="flex items-center gap-3">
          <PatientAvatar name={brief.full_name} photoUrl={patient?.photo_url} className="size-11" />
          <div className="min-w-0">
            <p className="truncate font-display text-xl leading-tight text-ink-heading">{brief.full_name}</p>
            <p className="font-mono text-xs text-ink-muted">{brief.patient_id}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-ink-body">
          {brief.age} y · {labelOf(GENDERS, brief.gender)}
        </p>

        <h3 className="mt-5 mb-2 text-xs font-medium tracking-wide text-status-urgent-text uppercase">
          Allergies
        </h3>
        <Allergies patient={patient} />

        <h3 className="mt-5 mb-1 text-xs font-medium tracking-wide text-ink-muted uppercase">Last visit</h3>
        {lastVisit === undefined ? (
          <Skeleton className="h-5 w-28" />
        ) : lastVisit ? (
          <p className="text-sm text-ink-body">
            {formatDate(lastVisit.completed_at ?? lastVisit.started_at)}
            {lastVisit.diagnoses[0] ? (
              <span className="block text-xs text-ink-muted">{lastVisit.diagnoses[0].description}</span>
            ) : null}
          </p>
        ) : (
          <p className="text-sm text-ink-muted">First visit</p>
        )}

        <h3 className="mt-5 mb-1 text-xs font-medium tracking-wide text-ink-muted uppercase">This visit</h3>
        <p className="text-sm text-ink-body">
          {visit.visit_type === "FOLLOW_UP" ? "Follow-up" : "New"}
          {startedAt(visit.started_at) ? ` · started ${startedAt(visit.started_at)}` : ""}
        </p>

        <Link
          href={profileHref}
          className="mt-5 inline-block text-sm text-clay-text underline-offset-4 hover:underline"
        >
          Open full profile
        </Link>
      </div>
    </aside>
  );
}

/** Below xl the rail is hidden: a slim strip with the essentials sits above the step instead. */
export function SummaryStrip({ visit, patient }: { visit: VisitDetail; patient: Patient | undefined }) {
  const brief = visit.patient_detail;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-card px-4 py-3 shadow-highlight xl:hidden">
      <span className="font-mono text-xs text-ink-muted">{brief.patient_id}</span>
      <span className="text-sm text-ink-body">{brief.age} y</span>
      <div className="min-w-0">
        <Allergies patient={patient} />
      </div>
    </div>
  );
}
