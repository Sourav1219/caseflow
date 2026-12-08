"use client";

/** Step 8: a readable summary of every section with "Edit" links, the items still missing (from the
 * server, live), and Complete visit with a confirm dialog. After completing: a short success
 * animation, then the patient's profile. A completed visit shows only this summary, read-only. */
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, LockIcon, PencilIcon } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PrescriptionDialog } from "@/components/prescriptions/prescription-dialog";
import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { formatDate } from "@/lib/patients/format";
import { heldItems, stepsFor, type WizardStep } from "@/lib/visits/clinical";
import {
  examinationFacts,
  historyFacts,
  planFacts,
  presentIllnessFacts,
  systemsFacts,
} from "@/lib/visits/facts";
import type { VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import {
  ComplaintsContent,
  DiagnosesContent,
  Facts,
  MedicinesContent,
  PrivateNotes,
  VitalsLine,
} from "../sections";
import { useVisitHistory, visitKey } from "../use-visit";

function Section({
  steps,
  step,
  onEdit,
  children,
}: {
  steps: WizardStep[];
  step: number;
  onEdit?: (step: number) => void;
  children: ReactNode;
}) {
  const index = steps.findIndex((item) => item.number === step);
  if (index < 0) return null; // not part of this kind of visit
  return (
    <section className="rounded-lg border border-line bg-card p-5 shadow-highlight">
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-7 place-items-center rounded-full bg-accent-soft font-mono text-xs text-accent-text">
          {index + 1}
        </span>
        <h3 className="font-display text-xl text-ink-heading">{steps[index].title}</h3>
        {onEdit ? (
          <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => onEdit(step)}>
            <PencilIcon /> Edit
          </Button>
        ) : null}
      </div>
      <div className="space-y-2 text-sm text-ink-body">{children}</div>
    </section>
  );
}

export function ReviewStep({
  visit,
  onEdit,
  profileHref,
}: {
  visit: VisitDetail;
  onEdit?: (step: number) => void;
  profileHref: string;
}) {
  const readOnly = visit.status === "COMPLETED";
  const edit = readOnly ? undefined : onEdit;
  const history = useVisitHistory(visit.id);
  const { held } = useAutosave();
  // What the server still needs, plus typed input that can't be saved yet (it would be lost).
  const missing = [...heldItems(held), ...(visit.missing_for_completion ?? [])];
  const steps = stepsFor(visit.follow_up_form);
  const [done, setDone] = useState(false);

  if (done) return <Completed visit={visit} profileHref={profileHref} />;

  return (
    <div className="space-y-4">
      {readOnly ? (
        <div className="flex items-center gap-3 rounded-lg border border-line bg-subtle px-5 py-4 text-sm">
          <LockIcon className="size-4 text-ink-muted" />
          <span className="text-ink-body">
            Completed {visit.completed_at ? `on ${formatDate(visit.completed_at)}` : ""}. This visit is
            read-only.
          </span>
        </div>
      ) : missing.length ? (
        <div
          role="alert"
          className="rounded-lg border border-status-urgent-text/30 bg-status-urgent-bg px-5 py-4"
        >
          <p className="flex items-center gap-2 font-medium text-status-urgent-text">
            <CircleAlertIcon className="size-4" /> Before you can complete this visit
          </p>
          <ul className="mt-2 space-y-1.5">
            {missing.map((item) => (
              <li
                key={item.section}
                className="flex flex-wrap items-center gap-2 text-sm text-status-urgent-text"
              >
                {item.message}
                <Button type="button" size="xs" variant="outline" onClick={() => onEdit?.(item.step)}>
                  Go to {steps.find((step) => step.number === item.step)?.short.toLowerCase()}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Section steps={steps} step={1} onEdit={edit}>
        <VitalsLine visit={visit} />
      </Section>

      <Section steps={steps} step={2} onEdit={edit}>
        <ComplaintsContent visit={visit} />
      </Section>

      <Section steps={steps} step={3} onEdit={edit}>
        <Facts facts={presentIllnessFacts(visit)} />
      </Section>

      <Section steps={steps} step={4} onEdit={edit}>
        {history.data ? (
          <>
            {visit.history_reviewed_at ? null : (
              <p className="text-ink-muted">Not reviewed in this visit yet.</p>
            )}
            <Facts facts={historyFacts(history.data)} />
          </>
        ) : (
          <p className="text-ink-muted">Loading…</p>
        )}
      </Section>

      <Section steps={steps} step={5} onEdit={edit}>
        <Facts facts={systemsFacts(visit)} />
      </Section>

      <Section steps={steps} step={6} onEdit={edit}>
        <Facts facts={examinationFacts(visit)} />
      </Section>

      <Section steps={steps} step={7} onEdit={edit}>
        <DiagnosesContent visit={visit} />
        <MedicinesContent visit={visit} />
        <Facts facts={planFacts(visit)} />
        <PrivateNotes visit={visit} />
      </Section>

      {readOnly ? null : (
        <CompleteButton visit={visit} disabled={missing.length > 0} onDone={() => setDone(true)} />
      )}
    </div>
  );
}

/** The success animation; then the prescription (if there is one), then the patient's profile. */
function Completed({ visit, profileHref }: { visit: VisitDetail; profileHref: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  const prescriptionId = visit.prescription_items?.length ? visit.prescription_id : null;

  useEffect(() => {
    const timer = window.setTimeout(
      () => (prescriptionId ? setPreview(true) : router.push(profileHref)),
      1600,
    );
    return () => window.clearTimeout(timer);
  }, [prescriptionId, profileHref, router]);

  return (
    <>
      <CompletedAnimation
        name={visit.patient_detail.full_name}
        next={prescriptionId ? "Opening the prescription…" : undefined}
      />
      {prescriptionId ? (
        <PrescriptionDialog
          open={preview}
          onOpenChange={(open) => {
            setPreview(open);
            if (!open) router.push(profileHref);
          }}
          prescriptionId={prescriptionId}
          patientId={visit.patient}
        />
      ) : null}
    </>
  );
}

function CompleteButton({
  visit,
  disabled,
  onDone,
}: {
  visit: VisitDetail;
  disabled: boolean;
  onDone: () => void;
}) {
  const { flush } = useAutosave();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const complete = async () => {
    setBusy(true);
    try {
      if (!(await flush())) {
        toast.error("Some changes couldn't be saved. Check the connection and try again.");
        return;
      }
      const completed = await api.post<VisitDetail>(`/api/visits/${visit.id}/complete/`);
      queryClient.setQueryData(visitKey(visit.id), completed);
      void queryClient.invalidateQueries({ queryKey: ["visit-drafts"] });
      void queryClient.invalidateQueries({ queryKey: ["patient", visit.patient] });
      setOpen(false);
      onDone();
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: visitKey(visit.id) });
      toast.error(isApiError(error) ? error.detail : "The visit couldn't be completed.");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 rounded-lg border border-line bg-card px-5 py-4 shadow-highlight">
      <p className="mr-auto text-sm text-ink-muted">
        {disabled ? "Complete the items above first." : "Everything required is recorded."}
      </p>
      <Button type="button" size="lg" disabled={disabled} onClick={() => setOpen(true)}>
        Complete visit
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Complete this visit?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything is saved first. Afterwards the visit is read-only: nothing in it can be changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void complete();
              }}
              disabled={busy}
            >
              {busy ? "Completing…" : "Complete visit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** A circle and a check mark drawing themselves (~0.6 s in all), then the profile opens. */
function CompletedAnimation({ name, next }: { name: string; next?: string }) {
  return (
    <div
      role="status"
      className="grid place-items-center rounded-lg border border-line bg-card px-6 py-16 text-center shadow-highlight"
    >
      <svg viewBox="0 0 64 64" className="size-20" aria-hidden>
        <motion.circle
          cx={32}
          cy={32}
          r={28}
          className="fill-status-active-bg stroke-status-active-text [stroke-width:3]"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
        <motion.path
          d="M20 33 L28 41 L44 24"
          className="fill-none stroke-status-active-text [stroke-width:4] [stroke-linecap:round] [stroke-linejoin:round]"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.3, duration: 0.25, ease: "easeOut" }}
        />
      </svg>
      <p className="mt-5 font-display text-3xl text-ink-heading">Visit completed</p>
      <p className="mt-1 text-sm text-ink-muted">{next ?? `Taking you to ${name}'s profile…`}</p>
    </div>
  );
}
