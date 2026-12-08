"use client";

/**
 * The case-taking wizard at /doctor/visits/[id]: stepper | step | patient summary.
 * The step lives in the URL (?step=3) so a reload stays put. Moving between steps saves first and slides
 * the new step in (200 ms, opacity only for reduced motion); nothing animates while typing.
 * Keys: Ctrl+→ / Ctrl+← next / previous step (not inside a text box, where they move by word),
 * Ctrl+S (or ⌘S) saves now. A follow-up uses the shorter step list. A visit that is already completed
 * when opened shows its record instead.
 */
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { SessionExpiredDialog } from "@/components/auth/session-expired-dialog";
import { PatientLoadError, usePatient } from "@/components/patients/use-patient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/patients/format";
import {
  heldItems,
  LAST_STEP,
  missingByStep,
  stepsDone,
  stepsFor,
  type WizardStep,
} from "@/lib/visits/clinical";
import { readRos, type VisitDetail } from "@/lib/visits/types";

import { AutosaveChip, AutosaveProvider, useAutosave } from "./autosave";
import { ComplaintsStep } from "./steps/complaints-step";
import { ExaminationStep } from "./steps/examination-step";
import { HistoryStep } from "./steps/history-step";
import { PlanStep } from "./steps/plan-step";
import { PresentIllnessStep } from "./steps/present-illness-step";
import { ProgressStep } from "./steps/progress-step";
import { ReviewStep } from "./steps/review-step";
import { SystemsStep } from "./steps/systems-step";
import { VitalsStep } from "./steps/vitals-step";
import { useLastVisit, useVisit } from "./use-visit";
import { VisitRecord } from "./visit-record";
import { Stepper, SummaryRail, SummaryStrip } from "./wizard-chrome";

export function VisitWizard({ id }: { id: number }) {
  return (
    <AutosaveProvider>
      <MotionConfig reducedMotion="user">
        <Wizard id={id} />
      </MotionConfig>
      <ResumeAfterSignIn />
    </AutosaveProvider>
  );
}

/** If the session ends mid-case, sign in here and resend the saves that failed meanwhile. */
function ResumeAfterSignIn() {
  const { retry } = useAutosave();
  return <SessionExpiredDialog onRestored={retry} />;
}

const clampStep = (steps: WizardStep[], value: string | null) =>
  steps.find((step) => step.number === Number(value))?.number ?? steps[0].number;

function Wizard({ id }: { id: number }) {
  const visitQuery = useVisit(id);

  if (visitQuery.isPending) return <WizardSkeleton />;
  if (visitQuery.isError) {
    if (visitQuery.error.status === 404) return <VisitNotFound />;
    return <PatientLoadError error={visitQuery.error} />;
  }
  return <Opened key={visitQuery.data.id} visit={visitQuery.data} />;
}

/** Decided once per visit, so completing it in the wizard still plays the success animation. */
function Opened({ visit }: { visit: VisitDetail }) {
  const [wasCompleted] = useState(() => visit.status === "COMPLETED");
  return wasCompleted ? <VisitRecord id={visit.id} /> : <LoadedWizard visit={visit} />;
}

function LoadedWizard({ visit }: { visit: VisitDetail }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { flush, held } = useAutosave();
  const patient = usePatient(visit.patient);
  const lastVisit = useLastVisit(visit.patient, visit.id);
  const locked = visit.status === "COMPLETED";
  const steps = stepsFor(visit.follow_up_form);
  const step = locked ? LAST_STEP : clampStep(steps, params.get("step"));
  const index = steps.findIndex((item) => item.number === step);
  const [direction, setDirection] = useState(1);
  const top = useRef<HTMLDivElement>(null);

  const profileHref = `/doctor/patients/${visit.patient}`;
  const done = stepsDone(visit, readRos(visit.review_of_systems));
  const attention = missingByStep([...heldItems(held), ...(visit.missing_for_completion ?? [])]);

  const goTo = useCallback(
    (next: number | undefined) => {
      if (locked || next === undefined || next === step) return;
      void flush();
      setDirection(next > step ? 1 : -1);
      router.replace(`${pathname}?step=${next}`, { scroll: false });
      top.current?.scrollIntoView({ block: "start", behavior: "instant" });
    },
    [flush, locked, pathname, router, step],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void flush();
        return;
      }
      if (!event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (event.target instanceof HTMLTextAreaElement) return; // Ctrl+arrows move by word there
      event.preventDefault();
      goTo(steps[index + (event.key === "ArrowRight" ? 1 : -1)]?.number);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush, goTo, index, steps]);

  const meta = steps[index];
  const nextStep = steps[index + 1];
  const started = visit.started_at
    ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(
        new Date(visit.started_at),
      )
    : null;

  return (
    <div ref={top} className="mx-auto max-w-7xl scroll-mt-24">
      <header className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.14em] text-ochre uppercase">
            {visit.visit_type === "FOLLOW_UP" ? "Follow-up visit" : "New visit"}
            {started ? ` · started ${started}` : ""}
          </p>
          <h2 className="mt-1 font-display text-3xl text-ink-heading sm:text-4xl">
            {visit.patient_detail.full_name}
          </h2>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {locked ? (
            <Badge variant="done">Completed {visit.completed_at ? formatDate(visit.completed_at) : ""}</Badge>
          ) : (
            <>
              <span className="hidden items-center gap-1 text-xs text-ink-muted md:flex">
                <Kbd>Ctrl</Kbd>
                <Kbd>→</Kbd> next
              </span>
              <AutosaveChip />
            </>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[12.5rem_minmax(0,1fr)] xl:grid-cols-[12.5rem_minmax(0,1fr)_16rem]">
        <Stepper
          steps={steps}
          current={step}
          done={done}
          attention={attention}
          onJump={goTo}
          locked={locked}
        />

        <div className="min-w-0 space-y-4">
          <SummaryStrip visit={visit} patient={patient.data} />
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl text-ink-heading">
              <span className="mr-2 font-mono text-sm text-ink-muted">
                {index + 1}/{steps.length}
              </span>
              {meta.title}
            </h2>
          </div>

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              initial={{ opacity: 0, x: direction * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <StepBody step={step} visit={visit} onEdit={goTo} profileHref={profileHref} />
            </motion.div>
          </AnimatePresence>

          {locked ? null : (
            <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={index === 0}
                onClick={() => goTo(steps[index - 1]?.number)}
              >
                <ChevronLeftIcon /> Previous
              </Button>
              {nextStep ? (
                <Button type="button" variant="outline" onClick={() => goTo(nextStep.number)}>
                  {nextStep.short} <ChevronRightIcon data-icon="inline-end" />
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <SummaryRail
          visit={visit}
          patient={patient.data}
          lastVisit={lastVisit.data}
          profileHref={profileHref}
        />
      </div>
    </div>
  );
}

function StepBody({
  step,
  visit,
  onEdit,
  profileHref,
}: {
  step: number;
  visit: VisitDetail;
  onEdit: (step: number) => void;
  profileHref: string;
}) {
  switch (step) {
    case 1:
      return <VitalsStep visit={visit} />;
    case 2:
      return visit.follow_up_form ? <ProgressStep visit={visit} /> : <ComplaintsStep visit={visit} />;
    case 3:
      return <PresentIllnessStep visit={visit} />;
    case 4:
      return <HistoryStep visit={visit} />;
    case 5:
      return <SystemsStep visit={visit} />;
    case 6:
      return <ExaminationStep visit={visit} />;
    case 7:
      return <PlanStep visit={visit} />;
    default:
      return <ReviewStep visit={visit} onEdit={onEdit} profileHref={profileHref} />;
  }
}

function WizardSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-5" aria-busy>
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-6 lg:grid-cols-[12.5rem_minmax(0,1fr)]">
        <Skeleton className="hidden h-96 lg:block" />
        <Skeleton className="h-96 rounded-lg" />
      </div>
    </div>
  );
}

function VisitNotFound() {
  return (
    <Empty className="rounded-lg border border-line bg-card py-14">
      <EmptyHeader>
        <EmptyTitle>Visit not found</EmptyTitle>
        <EmptyDescription>It may have been discarded, or the address is wrong.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href="/doctor/drafts">Open drafts</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
