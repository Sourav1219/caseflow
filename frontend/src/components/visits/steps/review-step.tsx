"use client";

/** Step 8: a readable summary of every section with "Edit" links, the items still missing (from the
 * server, live), and Complete visit with a confirm dialog. After completing: a short success
 * animation, then the patient's profile. A completed visit shows only this summary, read-only. */
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, LockIcon, PencilIcon } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { formatDate, labelOf } from "@/lib/patients/format";
import { CONDITION_STATUS, RELATIONS } from "@/lib/patients/history-config";
import {
  DURATION_UNITS,
  GENERAL_SIGNS,
  ROS_SYSTEMS,
  SYSTEMIC_EXAMS,
  WIZARD_STEPS,
} from "@/lib/visits/clinical";
import { readExamination, readRos, type VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { useVisitHistory, visitKey } from "../use-visit";

function Section({
  step,
  onEdit,
  children,
}: {
  step: number;
  onEdit?: (step: number) => void;
  children: ReactNode;
}) {
  const meta = WIZARD_STEPS[step - 1];
  return (
    <section className="rounded-lg border border-line bg-card p-5 shadow-highlight">
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-7 place-items-center rounded-full bg-accent-soft font-mono text-xs text-accent-text">
          {step}
        </span>
        <h3 className="font-display text-xl text-ink-heading">{meta.title}</h3>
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

const Nothing = () => <p className="text-ink-muted">Nothing recorded.</p>;

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <span className="text-ink-muted">{label}: </span>
      {children}
    </p>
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
  const ros = readRos(visit.review_of_systems);
  const exam = readExamination(visit.examination);
  const missing = visit.missing_for_completion ?? [];
  const [done, setDone] = useState(false);

  const v = visit.vitals;
  const vitals = v
    ? [
        v.bp_systolic != null || v.bp_diastolic != null
          ? `BP ${v.bp_systolic ?? "–"}/${v.bp_diastolic ?? "–"} mmHg`
          : null,
        v.pulse != null ? `Pulse ${v.pulse}/min` : null,
        v.temperature_c != null ? `Temp ${Number(v.temperature_c)} °C` : null,
        v.respiratory_rate != null ? `RR ${v.respiratory_rate}/min` : null,
        v.spo2 != null ? `SpO₂ ${v.spo2}%` : null,
        v.weight_kg != null ? `Weight ${Number(v.weight_kg)} kg` : null,
        v.height_cm != null ? `Height ${Number(v.height_cm)} cm` : null,
        v.bmi != null ? `BMI ${v.bmi}` : null,
      ].filter(Boolean)
    : [];
  const hpi = visit.present_illness;
  const hpiLines: [string, string][] = hpi
    ? (
        [
          ["Onset", hpi.onset],
          ["Location", hpi.location],
          ["Duration", hpi.duration_text],
          ["Character", hpi.character],
          ["Aggravating", hpi.aggravating_factors],
          ["Relieving", hpi.relieving_factors],
          ["Radiation", hpi.radiation],
          ["Timing", hpi.timing],
          ["Associated symptoms", hpi.associated_symptoms],
          ["Treatments tried", hpi.treatments_tried],
          ["Narrative", hpi.narrative],
        ] as [string, string | undefined][]
      ).filter((pair): pair is [string, string] => Boolean(pair[1]?.trim()))
    : [];
  const findings = GENERAL_SIGNS.filter((sign) => exam.general_findings[sign.key] != null);
  const systemic = SYSTEMIC_EXAMS.filter((system) => exam.systemic_examination[system.key]?.trim());
  const rosPositive = ROS_SYSTEMS.filter((system) => ros[system.key]?.positives.length);
  const rosNormal = ROS_SYSTEMS.filter(
    (system) => !ros[system.key]?.positives.length && ros[system.key]?.negatives.length,
  );
  const rosNotes = ROS_SYSTEMS.filter((system) => ros[system.key]?.notes.trim());

  if (done) return <CompletedAnimation name={visit.patient_detail.full_name} />;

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
                  Go to step {item.step}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Section step={1} onEdit={edit}>
        {vitals.length ? <p className="font-mono text-[13px]">{vitals.join(" · ")}</p> : <Nothing />}
      </Section>

      <Section step={2} onEdit={edit}>
        {visit.chief_complaints?.length ? (
          <ol className="list-decimal space-y-0.5 pl-5">
            {visit.chief_complaints.map((item) => (
              <li key={item.id}>
                {item.complaint}
                {item.duration_value ? (
                  <span className="text-ink-muted">
                    {" "}
                    × {item.duration_value} {labelOf(DURATION_UNITS, item.duration_unit)}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <Nothing />
        )}
      </Section>

      <Section step={3} onEdit={edit}>
        {hpiLines.length || hpi?.severity != null || exam.body_map.length ? (
          <>
            {hpiLines.map(([label, value]) => (
              <Line key={label} label={label}>
                {value}
              </Line>
            ))}
            {hpi?.severity != null ? <Line label="Pain">{hpi.severity}/10</Line> : null}
            {exam.body_map.length ? (
              <Line label="Body map">
                {exam.body_map
                  .map(
                    (point, i) =>
                      `${i + 1}. ${point.label || "unlabelled"} (${point.view}${point.pain != null ? `, ${point.pain}/10` : ""})`,
                  )
                  .join("; ")}
              </Line>
            ) : null}
          </>
        ) : (
          <Nothing />
        )}
      </Section>

      <Section step={4} onEdit={edit}>
        {history.data ? (
          <>
            {visit.history_reviewed_at ? null : (
              <p className="text-ink-muted">Not reviewed in this visit yet.</p>
            )}
            <Line label="Conditions">
              {history.data.conditions?.length
                ? history.data.conditions
                    .map(
                      (item) =>
                        `${item.condition}${item.status ? ` (${labelOf(CONDITION_STATUS, item.status).toLowerCase()})` : ""}`,
                    )
                    .join(", ")
                : "none"}
            </Line>
            <Line label="Surgeries">
              {history.data.surgeries?.length
                ? history.data.surgeries.map((item) => item.procedure).join(", ")
                : "none"}
            </Line>
            <Line label="Family">
              {history.data.family_history?.length
                ? history.data.family_history
                    .map((item) => `${labelOf(RELATIONS, item.relation)}: ${item.condition}`)
                    .join(", ")
                : "none"}
            </Line>
            <Line label="Medications">
              {history.data.medications?.length
                ? history.data.medications
                    .map(
                      (item) =>
                        [item.name, item.dose, item.frequency].filter(Boolean).join(" ") +
                        (item.is_current ? "" : " (past)"),
                    )
                    .join(", ")
                : "none"}
            </Line>
          </>
        ) : (
          <p className="text-ink-muted">Loading…</p>
        )}
      </Section>

      <Section step={5} onEdit={edit}>
        {rosPositive.length || rosNormal.length || rosNotes.length ? (
          <>
            {rosPositive.map((system) => (
              <Line key={system.key} label={system.label}>
                <span className="text-status-urgent-text">{ros[system.key].positives.join(", ")}</span>
              </Line>
            ))}
            {rosNormal.length ? (
              <Line label="No complaints">{rosNormal.map((system) => system.label).join(", ")}</Line>
            ) : null}
            {rosNotes.map((system) => (
              <Line key={`${system.key}-notes`} label={`${system.label} notes`}>
                {ros[system.key].notes}
              </Line>
            ))}
          </>
        ) : (
          <Nothing />
        )}
      </Section>

      <Section step={6} onEdit={edit}>
        {findings.length || exam.general_examination.trim() || systemic.length ? (
          <>
            {findings.length ? (
              <Line label="General">
                {findings
                  .map((sign) => `${sign.label} ${exam.general_findings[sign.key] ? "present" : "absent"}`)
                  .join(", ")}
              </Line>
            ) : null}
            {exam.general_examination.trim() ? <Line label="Notes">{exam.general_examination}</Line> : null}
            {systemic.map((system) => (
              <Line key={system.key} label={system.label}>
                {exam.systemic_examination[system.key]}
              </Line>
            ))}
          </>
        ) : (
          <Nothing />
        )}
      </Section>

      <Section step={7} onEdit={edit}>
        {visit.diagnoses?.length ? (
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
        ) : (
          <Nothing />
        )}
        {visit.investigations_advised ? (
          <Line label="Investigations">{visit.investigations_advised}</Line>
        ) : null}
        {visit.advice ? <Line label="Advice">{visit.advice}</Line> : null}
        <Line label="Follow-up">{visit.follow_up_date ? formatDate(visit.follow_up_date) : "none"}</Line>
        {visit.doctor_private_notes ? (
          <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2">
            <LockIcon className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
            <span>
              <span className="text-ink-muted">Private notes (not visible to patient): </span>
              {visit.doctor_private_notes}
            </span>
          </p>
        ) : null}
      </Section>

      {readOnly ? null : (
        <CompleteButton
          visit={visit}
          disabled={missing.length > 0}
          onDone={() => setDone(true)}
          profileHref={profileHref}
        />
      )}
    </div>
  );
}

function CompleteButton({
  visit,
  disabled,
  onDone,
  profileHref,
}: {
  visit: VisitDetail;
  disabled: boolean;
  onDone: () => void;
  profileHref: string;
}) {
  const { flush } = useAutosave();
  const queryClient = useQueryClient();
  const router = useRouter();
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
      window.setTimeout(() => router.push(profileHref), 1600);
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
function CompletedAnimation({ name }: { name: string }) {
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
      <p className="mt-1 text-sm text-ink-muted">Taking you to {name}&apos;s profile…</p>
    </div>
  );
}
