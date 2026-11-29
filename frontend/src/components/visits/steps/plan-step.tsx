"use client";

/** Step 7: diagnosis and plan. Diagnoses (provisional/final, optional ICD-10), investigations,
 * the prescription, advice, follow-up date with quick chips, and private notes that the patient never
 * sees. The follow-up wizard uses the same step. */
import { addDays, addMonths, format, parseISO } from "date-fns";
import { LockIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { PrescriptionBuilder } from "@/components/prescriptions/prescription-builder";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clinicToday } from "@/lib/patients/format";
import type { DiagnosisKind, VisitDetail } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

import { useAutosave } from "../autosave";
import { DictationTextarea } from "../dictation";
import { StepCard } from "../fields";
import { useSaveVisit } from "../use-visit";

interface Row {
  key: string;
  description: string;
  icd10: string;
  kind: DiagnosisKind;
}

let counter = 0;
const newKey = () => `d${Date.now().toString(36)}${(counter += 1)}`;

const QUICK = [
  { label: "3 days", date: (from: Date) => addDays(from, 3) },
  { label: "1 week", date: (from: Date) => addDays(from, 7) },
  { label: "2 weeks", date: (from: Date) => addDays(from, 14) },
  { label: "1 month", date: (from: Date) => addMonths(from, 1) },
];

export function PlanStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const [rows, setRows] = useState<Row[]>(() => {
    const saved = (visit.diagnoses ?? []).map((item) => ({
      key: newKey(),
      description: item.description,
      icd10: item.icd10_code ?? "",
      kind: (item.kind ?? "PROVISIONAL") as DiagnosisKind,
    }));
    return saved.length ? saved : [{ key: newKey(), description: "", icd10: "", kind: "PROVISIONAL" }];
  });
  const [plan, setPlan] = useState({
    investigations_advised: visit.investigations_advised ?? "",
    advice: visit.advice ?? "",
    follow_up_date: visit.follow_up_date ?? "",
    doctor_private_notes: visit.doctor_private_notes ?? "",
  });

  const commitRows = (next: Row[]) => {
    setRows(next);
    const payload = next
      .filter((row) => row.description.trim())
      .map((row) => ({
        description: row.description.trim(),
        icd10_code: row.icd10.trim().toUpperCase(),
        kind: row.kind,
      }));
    schedule("diagnoses", () => save({ diagnoses: payload }));
  };
  const updateRow = (key: string, patch: Partial<Row>) =>
    commitRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const commitPlan = (patch: Partial<typeof plan>) => {
    const next = { ...plan, ...patch };
    setPlan(next);
    schedule("plan", () => save({ ...next, follow_up_date: next.follow_up_date || null }));
  };

  const today = parseISO(clinicToday());

  return (
    <div className="space-y-5">
      <StepCard
        title="Diagnosis"
        description="At least one is needed to complete the visit."
        action={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setRows([...rows, { key: newKey(), description: "", icd10: "", kind: "PROVISIONAL" }])
            }
          >
            <PlusIcon /> Add diagnosis
          </Button>
        }
      >
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className="flex flex-wrap items-center gap-2 rounded-md border border-line-soft bg-card p-2"
            >
              <Input
                aria-label={`Diagnosis ${index + 1}`}
                placeholder="e.g. Acute viral fever"
                value={row.description}
                onChange={(event) => updateRow(row.key, { description: event.target.value })}
                className="min-w-[11rem] flex-1"
              />
              <Input
                aria-label={`ICD-10 code of diagnosis ${index + 1} (optional)`}
                placeholder="ICD-10"
                value={row.icd10}
                maxLength={10}
                onChange={(event) => updateRow(row.key, { icd10: event.target.value })}
                className="w-28 font-mono uppercase"
              />
              <div
                role="group"
                aria-label={`Kind of diagnosis ${index + 1}`}
                className="inline-flex rounded-pill border border-line bg-card p-1"
              >
                {(["PROVISIONAL", "FINAL"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={row.kind === kind}
                    onClick={() => updateRow(row.key, { kind })}
                    className={cn(
                      "h-8 rounded-pill px-3 text-xs font-medium transition-colors",
                      row.kind === kind
                        ? "bg-subtle text-ink-heading shadow-highlight"
                        : "text-ink-muted hover:text-ink-heading",
                    )}
                  >
                    {kind === "FINAL" ? "Final" : "Provisional"}
                  </button>
                ))}
              </div>
              {rows.length > 1 ? (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove diagnosis ${index + 1}`}
                  onClick={() => commitRows(rows.filter((item) => item.key !== row.key))}
                >
                  <Trash2Icon />
                </Button>
              ) : (
                <span className="size-8" />
              )}
            </li>
          ))}
        </ul>
      </StepCard>

      <PrescriptionBuilder visit={visit} />

      <StepCard title="Plan">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="plan-investigations" className="text-ink-body">
              Investigations advised
            </Label>
            <DictationTextarea
              id="plan-investigations"
              rows={4}
              placeholder="e.g. CBC, dengue NS1, urine routine"
              value={plan.investigations_advised}
              onValueChange={(value) => commitPlan({ investigations_advised: value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-advice" className="text-ink-body">
              Advice
            </Label>
            <DictationTextarea
              id="plan-advice"
              rows={4}
              placeholder="Rest, fluids, diet, warning signs to return early"
              value={plan.advice}
              onValueChange={(value) => commitPlan({ advice: value })}
            />
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <Label htmlFor="plan-follow-up" className="text-ink-body">
            Follow-up
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="plan-follow-up"
              type="date"
              min={clinicToday()}
              value={plan.follow_up_date}
              onChange={(event) => commitPlan({ follow_up_date: event.target.value })}
              className="w-44 font-mono"
            />
            {QUICK.map((quick) => {
              const value = format(quick.date(today), "yyyy-MM-dd");
              return (
                <Button
                  key={quick.label}
                  type="button"
                  size="sm"
                  variant={plan.follow_up_date === value ? "secondary" : "outline"}
                  aria-pressed={plan.follow_up_date === value}
                  onClick={() => commitPlan({ follow_up_date: value })}
                >
                  {quick.label}
                </Button>
              );
            })}
            {plan.follow_up_date ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => commitPlan({ follow_up_date: "" })}
              >
                No follow-up
              </Button>
            ) : null}
          </div>
        </div>
      </StepCard>

      <StepCard
        title="Private notes"
        description="For the clinical team only."
        action={
          <Badge variant="secondary">
            <LockIcon /> Not visible to patient
          </Badge>
        }
      >
        <DictationTextarea
          id="plan-private"
          rows={3}
          aria-label="Private notes, not visible to the patient"
          placeholder="Impressions, things to watch next time"
          value={plan.doctor_private_notes}
          onValueChange={(value) => commitPlan({ doctor_private_notes: value })}
        />
      </StepCard>
    </div>
  );
}
