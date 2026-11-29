"use client";

/** The doctor's open drafts (GET /api/visits/drafts/), most recently edited first. "Resume" opens the
 * wizard at the first step that still has nothing in it. */
import { formatDistanceToNowStrict } from "date-fns";
import { NotebookPenIcon } from "lucide-react";
import Link from "next/link";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { LAST_STEP, stepsFor } from "@/lib/visits/clinical";
import type { DraftVisit } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

import { useDrafts } from "./use-visit";

/** The steps that hold data (all but review) and the first of them that is still empty. */
function progressOf(draft: DraftVisit) {
  const steps = stepsFor(Boolean(draft.follow_up_form));
  const dataSteps = steps.slice(0, -1);
  const resume = dataSteps.find((step) => !draft.steps_done.includes(step.number)) ?? steps[steps.length - 1];
  const count = dataSteps.filter((step) => draft.steps_done.includes(step.number)).length;
  return { dataSteps, count, resume: resume.number === LAST_STEP ? steps[steps.length - 1] : resume };
}

export function DraftsList() {
  const drafts = useDrafts();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="font-display text-3xl text-ink-heading sm:text-4xl">Drafts</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Visits you started but haven&apos;t completed, most recent first.
        </p>
      </div>

      {drafts.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
      ) : drafts.isError ? (
        <p className="text-sm text-status-urgent-text">{drafts.error.detail}</p>
      ) : drafts.data.length === 0 ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <NotebookPenIcon />
            </EmptyMedia>
            <EmptyTitle>No open drafts</EmptyTitle>
            <EmptyDescription>Open a patient&apos;s profile and choose Start case.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href="/doctor/patients">Find a patient</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="space-y-3">
          {drafts.data.map((draft) => {
            const { dataSteps, count, resume } = progressOf(draft);
            return (
              <li
                key={draft.id}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-lg border border-line bg-card p-4 shadow-highlight sm:grid-cols-[auto_minmax(0,1fr)_10rem_13.5rem] sm:p-5"
              >
                <PatientAvatar name={draft.patient.full_name} className="size-11" />
                <div className="min-w-0">
                  <p className="truncate font-display text-xl text-ink-heading">{draft.patient.full_name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    <span className="font-mono">{draft.patient.patient_id}</span> · edited{" "}
                    {formatDistanceToNowStrict(new Date(draft.updated_at), { addSuffix: true })}
                    {draft.follow_up_form ? " · follow-up" : ""}
                    {draft.started_at ? "" : " · waiting, not started"}
                  </p>
                  {draft.complaints.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {draft.complaints.map((complaint) => (
                        <Badge key={complaint} variant="secondary">
                          {complaint}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="col-span-2 space-y-1.5 sm:col-span-1">
                  <p className="text-xs text-ink-muted">
                    {count} of {dataSteps.length} steps
                  </p>
                  <div className="flex gap-1" aria-hidden>
                    {dataSteps.map((item) => (
                      <span
                        key={item.number}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          draft.steps_done.includes(item.number) ? "bg-accent-text" : "bg-line-strong",
                        )}
                      />
                    ))}
                  </div>
                </div>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="col-span-2 justify-self-start sm:col-span-1 sm:justify-self-end"
                >
                  <Link href={`/doctor/visits/${draft.id}?step=${resume.number}`}>
                    Resume at {resume.short.toLowerCase()} <ArrowIcon />
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
