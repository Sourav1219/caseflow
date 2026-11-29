/**
 * A visit's sections as [label, value] text pairs. The review step, the visit record, the printed
 * case sheet and the compare page all read a visit through these, so they always say the same thing.
 */
import { SOCIAL_FIELDS } from "@/components/patients/social-history-card";
import { formatDate, labelOf } from "@/lib/patients/format";
import { CONDITION_STATUS, RELATIONS } from "@/lib/patients/history-config";

import { DURATION_UNITS, GENERAL_SIGNS, ROS_SYSTEMS, SYSTEMIC_EXAMS } from "./clinical";
import { readExamination, readRos, type ChiefComplaint, type VisitDetail, type VisitHistory } from "./types";

export type Fact = [label: string, value: string];

const filled = (facts: [string, string | null | undefined | false][]): Fact[] =>
  facts.filter((pair): pair is Fact => typeof pair[1] === "string" && pair[1].trim() !== "");

export const VITAL_LABELS: Record<string, { label: string; unit: string }> = {
  bp_systolic: { label: "BP systolic", unit: "mmHg" },
  bp_diastolic: { label: "BP diastolic", unit: "mmHg" },
  pulse: { label: "Pulse", unit: "/min" },
  temperature_c: { label: "Temperature", unit: "°C" },
  respiratory_rate: { label: "Respiratory rate", unit: "/min" },
  spo2: { label: "SpO₂", unit: "%" },
  weight_kg: { label: "Weight", unit: "kg" },
  height_cm: { label: "Height", unit: "cm" },
  bmi: { label: "BMI", unit: "" },
};

export function vitalFacts(visit: VisitDetail): Fact[] {
  const v = visit.vitals;
  if (!v) return [];
  const bp =
    v.bp_systolic != null || v.bp_diastolic != null
      ? `${v.bp_systolic ?? "–"}/${v.bp_diastolic ?? "–"} mmHg`
      : null;
  return filled([
    ["BP", bp],
    ["Pulse", v.pulse != null && `${v.pulse}/min`],
    ["Temp", v.temperature_c != null && `${Number(v.temperature_c)} °C`],
    ["RR", v.respiratory_rate != null && `${v.respiratory_rate}/min`],
    ["SpO₂", v.spo2 != null && `${v.spo2}%`],
    ["Weight", v.weight_kg != null && `${Number(v.weight_kg)} kg`],
    ["Height", v.height_cm != null && `${Number(v.height_cm)} cm`],
    ["BMI", v.bmi != null && String(v.bmi)],
  ]);
}

export function complaintDuration(item: ChiefComplaint): string {
  return item.duration_value ? `× ${item.duration_value} ${labelOf(DURATION_UNITS, item.duration_unit)}` : "";
}

export function presentIllnessFacts(visit: VisitDetail): Fact[] {
  const hpi = visit.present_illness;
  const points = readExamination(visit.examination).body_map;
  return filled([
    ["Onset", hpi?.onset],
    ["Location", hpi?.location],
    ["Duration", hpi?.duration_text],
    ["Character", hpi?.character],
    ["Aggravating", hpi?.aggravating_factors],
    ["Relieving", hpi?.relieving_factors],
    ["Radiation", hpi?.radiation],
    ["Timing", hpi?.timing],
    ["Associated symptoms", hpi?.associated_symptoms],
    ["Treatments tried", hpi?.treatments_tried],
    ["Narrative", hpi?.narrative],
    ["Pain", hpi?.severity != null && `${hpi.severity}/10`],
    [
      "Body map",
      points
        .map(
          (point, i) =>
            `${i + 1}. ${point.label || "unlabelled"} (${point.view}${point.pain != null ? `, ${point.pain}/10` : ""})`,
        )
        .join("; "),
    ],
  ]);
}

/** Past, family and social history (the patient's, as it was reviewed). Empty lists say "none". */
export function historyFacts(history: VisitHistory): Fact[] {
  const social = history.social_history as Record<string, unknown> | null | undefined;
  const list = (items: string[]) => items.join(", ") || "none";
  return filled([
    [
      "Conditions",
      list(
        (history.conditions ?? []).map(
          (item) =>
            `${item.condition}${item.status ? ` (${labelOf(CONDITION_STATUS, item.status).toLowerCase()})` : ""}`,
        ),
      ),
    ],
    ["Surgeries", list((history.surgeries ?? []).map((item) => item.procedure))],
    [
      "Family",
      list(
        (history.family_history ?? []).map(
          (item) => `${labelOf(RELATIONS, item.relation)}: ${item.condition}`,
        ),
      ),
    ],
    [
      "Medications",
      list(
        (history.medications ?? []).map(
          (item) =>
            [item.name, item.dose, item.frequency].filter(Boolean).join(" ") +
            (item.is_current ? "" : " (past)"),
        ),
      ),
    ],
    [
      "Social",
      social
        ? SOCIAL_FIELDS.map((field) => {
            const value = social[field.name];
            if (value === null || value === undefined || value === "") return "";
            const text = field.options ? labelOf(field.options, value) : String(value);
            return `${field.label}: ${text}`;
          })
            .filter(Boolean)
            .join("; ")
        : "",
    ],
  ]);
}

export function systemsFacts(visit: VisitDetail): Fact[] {
  const ros = readRos(visit.review_of_systems);
  const positive = ROS_SYSTEMS.filter((system) => ros[system.key]?.positives.length);
  const normal = ROS_SYSTEMS.filter(
    (system) => !ros[system.key]?.positives.length && ros[system.key]?.negatives.length,
  );
  return filled([
    ...positive.map((system): [string, string] => [system.label, ros[system.key].positives.join(", ")]),
    ["No complaints", normal.map((system) => system.label).join(", ")],
    ...ROS_SYSTEMS.map((system): [string, string] => [`${system.label} notes`, ros[system.key]?.notes ?? ""]),
  ]);
}

export function examinationFacts(visit: VisitDetail): Fact[] {
  const exam = readExamination(visit.examination);
  const findings = GENERAL_SIGNS.filter((sign) => exam.general_findings[sign.key] != null)
    .map((sign) => `${sign.label} ${exam.general_findings[sign.key] ? "present" : "absent"}`)
    .join(", ");
  return filled([
    ["General", findings],
    ["Notes", exam.general_examination],
    ...SYSTEMIC_EXAMS.map((system): [string, string] => [
      system.label,
      exam.systemic_examination[system.key] ?? "",
    ]),
  ]);
}

export function planFacts(visit: VisitDetail): Fact[] {
  return [
    ...filled([
      ["Investigations", visit.investigations_advised],
      ["Advice", visit.advice],
    ]),
    ["Follow-up", visit.follow_up_date ? formatDate(visit.follow_up_date) : "none"],
  ];
}
