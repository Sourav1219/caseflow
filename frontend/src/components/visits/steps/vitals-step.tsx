"use client";

/** Step 1: vitals. Pre-filled from check-in; BMI and its category update as you type; values outside
 * the usual adult range turn ochre or coral with a hint. Saves only the vitals section. */
import { InfoIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { bmiCategory, computeBmi, vitalFlag } from "@/lib/visits/clinical";
import type { VisitDetail, VisitPatch } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { MeasureField, StepCard } from "../fields";
import { useSaveVisit } from "../use-visit";

export const VITAL_INPUTS = [
  { key: "bp_systolic", label: "BP systolic", unit: "mmHg", int: true },
  { key: "bp_diastolic", label: "BP diastolic", unit: "mmHg", int: true },
  { key: "pulse", label: "Pulse", unit: "/min", int: true },
  { key: "temperature_c", label: "Temperature", unit: "°C", step: "0.1" },
  { key: "respiratory_rate", label: "Respiratory rate", unit: "/min", int: true },
  { key: "spo2", label: "SpO₂", unit: "%", int: true, max: 100 },
  { key: "weight_kg", label: "Weight", unit: "kg", step: "0.1" },
  { key: "height_cm", label: "Height", unit: "cm", step: "0.1" },
] as const;

type Key = (typeof VITAL_INPUTS)[number]["key"];
type Values = Record<Key, string>;

const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(iso),
  );

export function VitalsStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const recorded = visit.vitals;
  const [values, setValues] = useState<Values>(
    () =>
      Object.fromEntries(
        VITAL_INPUTS.map(({ key }) => [key, recorded?.[key] == null ? "" : String(Number(recorded[key]))]),
      ) as Values,
  );

  const change = (key: Key, value: string) => {
    const next = { ...values, [key]: value };
    setValues(next);
    const payload = Object.fromEntries(
      VITAL_INPUTS.map((field) => {
        const raw = next[field.key].trim();
        if (raw === "") return [field.key, null];
        return [field.key, "int" in field ? Math.round(Number(raw)) : raw];
      }),
    ) as NonNullable<VisitPatch["vitals"]>;
    schedule("vitals", () => save({ vitals: payload }));
  };

  const bmi = computeBmi(values.weight_kg, values.height_cm);
  const category = bmi === null ? null : bmiCategory(bmi);
  const fromCheckIn = recorded?.recorded_by_name && recorded.recorded_by !== visit.doctor;

  return (
    <StepCard
      title="Vitals"
      description="Usual adult ranges are flagged; nothing here blocks saving."
      action={
        fromCheckIn ? (
          <Badge variant="secondary">
            <InfoIcon /> From check-in · {recorded.recorded_by_name}, {time(recorded.updated_at)}
          </Badge>
        ) : null
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {VITAL_INPUTS.map((field) => (
          <MeasureField
            key={field.key}
            id={`vital-${field.key}`}
            label={field.label}
            unit={field.unit}
            step={"step" in field ? field.step : "1"}
            min={0}
            max={"max" in field ? field.max : undefined}
            value={values[field.key]}
            onChange={(value) => change(field.key, value)}
            flag={vitalFlag(field.key, values[field.key])}
          />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-md bg-subtle px-4 py-3">
        <span className="text-sm text-ink-muted">BMI</span>
        <span className="font-mono text-2xl text-ink-heading">{bmi ?? "–"}</span>
        {category ? (
          <Badge
            variant={category.tone === "ok" ? "success" : category.tone === "warn" ? "warning" : "urgent"}
          >
            {category.label}
          </Badge>
        ) : (
          <span className="text-xs text-ink-muted">Enter weight and height.</span>
        )}
        <span className="ml-auto text-xs text-ink-muted">Asian cut-offs (normal 18.5–22.9)</span>
      </div>
    </StepCard>
  );
}
