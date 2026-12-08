/**
 * Clinical reference data for the case wizard: the 8 steps, vitals ranges and hints, BMI categories,
 * review-of-systems symptoms, general examination signs and suggestion lists.
 * Ranges are for adults and only colour the field with a hint; they never block saving.
 */
import {
  ActivityIcon,
  ClipboardCheckIcon,
  HeartPulseIcon,
  HistoryIcon,
  ListChecksIcon,
  MessageSquareTextIcon,
  NotebookPenIcon,
  StethoscopeIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react";

import type { MissingItem, RosData, VisitDetail } from "./types";

export interface WizardStep {
  number: number;
  title: string;
  short: string;
  icon: LucideIcon;
}

export const WIZARD_STEPS: WizardStep[] = [
  { number: 1, title: "Vitals", short: "Vitals", icon: HeartPulseIcon },
  { number: 2, title: "Chief complaints", short: "Complaints", icon: MessageSquareTextIcon },
  { number: 3, title: "History of present illness", short: "Present illness", icon: ActivityIcon },
  { number: 4, title: "Past, family and social history", short: "History", icon: HistoryIcon },
  { number: 5, title: "Review of systems", short: "Systems", icon: ListChecksIcon },
  { number: 6, title: "Examination", short: "Examination", icon: StethoscopeIcon },
  { number: 7, title: "Diagnosis and plan", short: "Diagnosis", icon: NotebookPenIcon },
  { number: 8, title: "Review and complete", short: "Review", icon: ClipboardCheckIcon },
];

export const LAST_STEP = WIZARD_STEPS.length;

/**
 * The follow-up wizard is a shorter list of the same steps. Each keeps its number from the full wizard
 * (so ?step= and the server's step numbers mean the same thing) and is shown by its position, 1 to 5.
 */
export const FOLLOW_UP_STEPS: WizardStep[] = [
  WIZARD_STEPS[0],
  { number: 2, title: "Progress since the last visit", short: "Progress", icon: TrendingUpIcon },
  WIZARD_STEPS[5],
  WIZARD_STEPS[6],
  WIZARD_STEPS[7],
];

export const stepsFor = (followUp: boolean) => (followUp ? FOLLOW_UP_STEPS : WIZARD_STEPS);

export const PROGRESS_STATUSES = [
  { value: "IMPROVED", label: "Improved" },
  { value: "SAME", label: "Same" },
  { value: "WORSE", label: "Worse" },
  { value: "RESOLVED", label: "Resolved" },
] as const;

/** Steps that already hold data (same rules as the backend's Drafts list). */
export function stepsDone(visit: VisitDetail, ros: RosData): Set<number> {
  const vitals = visit.vitals;
  const vitalKeys = [
    "bp_systolic",
    "bp_diastolic",
    "pulse",
    "temperature_c",
    "respiratory_rate",
    "spo2",
    "weight_kg",
    "height_cm",
  ] as const;
  const done = new Set<number>();
  if (vitals && vitalKeys.some((key) => vitals[key] !== null && vitals[key] !== undefined)) done.add(1);
  // On a follow-up the carried-over rows exist from the start, so they count once the doctor has
  // answered them (Same included); Django stamps progress_reviewed_at on that first answer.
  const progressRecorded =
    visit.follow_up_form && Boolean(visit.progress_reviewed_at) && Boolean(visit.complaint_progress?.length);
  if (visit.chief_complaints?.length || progressRecorded) done.add(2);
  if (visit.present_illness) done.add(3);
  if (visit.history_reviewed_at) done.add(4);
  if (Object.values(ros).some((entry) => entry.positives.length || entry.negatives.length)) done.add(5);
  if (visit.examination) done.add(6);
  if (visit.diagnoses?.length) done.add(7);
  return done;
}

/** The wizard step of each autosave section that can hold input back (autosave `hold`). */
const HELD_STEP: Record<string, number> = { vitals: 1, chief_complaints: 2, history: 4, prescription: 7 };

/** Input that can't be saved yet, as "missing" items: Complete waits for it (audit VAL-06). */
export function heldItems(held: Record<string, string>): MissingItem[] {
  return Object.entries(held).map(([key, message]) => ({
    section: `held_${key}`,
    message,
    step: HELD_STEP[key] ?? 1,
  }));
}

export function missingByStep(missing: MissingItem[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const item of missing) map.set(item.step, [...(map.get(item.step) ?? []), item.message]);
  return map;
}

/* ---------- Vitals ---------- */

export type Flag = { tone: "warn" | "alert"; hint: string } | null;

type Rule = { below?: number; above?: number; tone: "warn" | "alert"; hint: string };

/** Checked in order; the first rule that matches wins (so put the most serious first). */
const RULES: Record<string, Rule[]> = {
  bp_systolic: [
    { above: 179, tone: "alert", hint: "Very high: hypertensive crisis range." },
    { below: 90, tone: "alert", hint: "Low systolic pressure." },
    { above: 139, tone: "warn", hint: "High (≥ 140)." },
    { above: 129, tone: "warn", hint: "Elevated (130–139)." },
  ],
  bp_diastolic: [
    { above: 119, tone: "alert", hint: "Very high diastolic pressure." },
    { above: 89, tone: "warn", hint: "High (≥ 90)." },
    { below: 60, tone: "warn", hint: "Low diastolic pressure." },
  ],
  pulse: [
    { above: 130, tone: "alert", hint: "Marked tachycardia." },
    { below: 45, tone: "alert", hint: "Marked bradycardia." },
    { above: 100, tone: "warn", hint: "Tachycardia (> 100)." },
    { below: 60, tone: "warn", hint: "Bradycardia (< 60)." },
  ],
  temperature_c: [
    { above: 39.4, tone: "alert", hint: "High fever (≥ 39.5 °C)." },
    { below: 35, tone: "alert", hint: "Hypothermia (< 35 °C)." },
    { above: 37.9, tone: "warn", hint: "Fever (≥ 38 °C)." },
    { above: 37.4, tone: "warn", hint: "Low-grade fever." },
  ],
  respiratory_rate: [
    { above: 30, tone: "alert", hint: "Very fast breathing (> 30)." },
    { below: 10, tone: "alert", hint: "Very slow breathing (< 10)." },
    { above: 20, tone: "warn", hint: "Fast breathing (> 20)." },
  ],
  spo2: [
    { below: 90, tone: "alert", hint: "SpO₂ below 90%: hypoxia." },
    { below: 94, tone: "warn", hint: "SpO₂ below 94%." },
  ],
};

/** Values a person can actually have; Django refuses anything outside them (VITAL_LIMITS in
 * apps/cases/serializers.py, keep in step). The softer RULES above only flag. */
export const VITAL_LIMITS: Record<string, { min: number; max: number; unit: string }> = {
  bp_systolic: { min: 50, max: 300, unit: "mmHg" },
  bp_diastolic: { min: 20, max: 200, unit: "mmHg" },
  pulse: { min: 20, max: 250, unit: "/min" },
  temperature_c: { min: 30, max: 45, unit: "°C" },
  respiratory_rate: { min: 4, max: 80, unit: "/min" },
  spo2: { min: 50, max: 100, unit: "%" },
  weight_kg: { min: 0.5, max: 350, unit: "kg" },
  height_cm: { min: 30, max: 250, unit: "cm" },
};

/** Decimal places Django stores for each vital (0 = whole numbers; the Vitals model). A value with
 * more is refused, never rounded (audit VAL-05: 72.5 used to be saved as 73). */
export const VITAL_DECIMALS: Record<string, number> = {
  bp_systolic: 0,
  bp_diastolic: 0,
  pulse: 0,
  temperature_c: 1,
  respiratory_rate: 0,
  spo2: 0,
  weight_kg: 2,
  height_cm: 1,
};

export const decimalsMessage = (places: number) =>
  places === 0 ? "Enter a whole number." : `Use at most ${places} decimal place${places > 1 ? "s" : ""}.`;

/** Why each vital can't be saved, with Django's messages (empty when all can). */
export function vitalErrors(values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  const number = (key: string) => (values[key]?.trim() ? Number(values[key]) : null);
  for (const [key, { min, max, unit }] of Object.entries(VITAL_LIMITS)) {
    const value = number(key);
    if (value === null) continue;
    const places = values[key].trim().split(".")[1]?.length ?? 0;
    if (Number.isNaN(value)) errors[key] = "Enter a number.";
    else if (places > (VITAL_DECIMALS[key] ?? 2)) errors[key] = decimalsMessage(VITAL_DECIMALS[key] ?? 2);
    else if (key === "temperature_c" && value >= 86 && value <= 113)
      errors[key] = "This looks like °F. Enter the temperature in °C (e.g. 37.2).";
    else if (value < min || value > max) errors[key] = `Enter a value from ${min} to ${max} ${unit}.`;
  }
  const systolic = number("bp_systolic");
  const diastolic = number("bp_diastolic");
  if (!errors.bp_diastolic && systolic !== null && diastolic !== null && systolic <= diastolic)
    errors.bp_diastolic = "Diastolic must be lower than systolic.";
  const bmi = computeBmi(values.weight_kg ?? "", values.height_cm ?? "");
  if (!errors.weight_kg && !errors.height_cm && bmi !== null && (bmi < 8 || bmi > 100))
    errors.height_cm = `Check the weight and height: they give a BMI of ${bmi}.`;
  return errors;
}

export function vitalFlag(field: string, raw: string): Flag {
  const value = Number(raw);
  if (raw.trim() === "" || Number.isNaN(value)) return null;
  for (const rule of RULES[field] ?? []) {
    if (
      (rule.above !== undefined && value > rule.above) ||
      (rule.below !== undefined && value < rule.below)
    ) {
      return { tone: rule.tone, hint: rule.hint };
    }
  }
  return null;
}

export function computeBmi(weightKg: string, heightCm: string): number | null {
  const weight = Number(weightKg);
  const height = Number(heightCm) / 100;
  if (!weight || !height) return null;
  return Math.round((weight / (height * height)) * 10) / 10;
}

/** Asian (WHO expert consultation) cut-offs, used in Indian clinical practice. */
export function bmiCategory(bmi: number): { label: string; tone: "ok" | "warn" | "alert" } {
  if (bmi < 18.5) return { label: "Underweight", tone: "warn" };
  if (bmi < 23) return { label: "Normal", tone: "ok" };
  if (bmi < 25) return { label: "Overweight", tone: "warn" };
  if (bmi < 30) return { label: "Obese (class I)", tone: "alert" };
  return { label: "Obese (class II)", tone: "alert" };
}

/* ---------- Complaints and present illness ---------- */

export const COMPLAINT_SUGGESTIONS = [
  "Fever",
  "Cough",
  "Cold and running nose",
  "Headache",
  "Body ache",
  "Sore throat",
  "Breathlessness",
  "Chest pain",
  "Abdominal pain",
  "Vomiting",
  "Loose stools",
  "Burning micturition",
  "Joint pain",
  "Back pain",
  "Giddiness",
  "Fatigue",
  "Rash",
  "Itching",
  "Palpitations",
  "Weight loss",
];

export const DURATION_UNITS = [
  { value: "HOURS", label: "hours" },
  { value: "DAYS", label: "days" },
  { value: "WEEKS", label: "weeks" },
  { value: "MONTHS", label: "months" },
  { value: "YEARS", label: "years" },
] as const;

export const ASSOCIATED_SYMPTOMS = [
  "Fever",
  "Chills",
  "Nausea",
  "Vomiting",
  "Sweating",
  "Fatigue",
  "Loss of appetite",
  "Dizziness",
  "Cough",
  "Breathlessness",
  "Rash",
  "Weight loss",
];

/* ---------- Review of systems ---------- */

export const ROS_SYSTEMS: { key: string; label: string; symptoms: string[] }[] = [
  {
    key: "general",
    label: "General",
    symptoms: ["Fever", "Weight loss", "Fatigue", "Night sweats", "Loss of appetite"],
  },
  {
    key: "cardiovascular",
    label: "Cardiovascular",
    symptoms: ["Chest pain", "Palpitations", "Breathless on exertion", "Orthopnoea", "Leg swelling"],
  },
  {
    key: "respiratory",
    label: "Respiratory",
    symptoms: ["Cough", "Sputum", "Wheeze", "Breathlessness", "Haemoptysis"],
  },
  {
    key: "gastrointestinal",
    label: "Gastrointestinal",
    symptoms: ["Nausea", "Vomiting", "Abdominal pain", "Diarrhoea", "Constipation", "Blood in stool"],
  },
  {
    key: "genitourinary",
    label: "Genitourinary",
    symptoms: ["Burning micturition", "Frequency", "Urgency", "Haematuria", "Discharge"],
  },
  {
    key: "musculoskeletal",
    label: "Musculoskeletal",
    symptoms: ["Joint pain", "Joint swelling", "Back pain", "Stiffness", "Muscle weakness"],
  },
  {
    key: "neurological",
    label: "Neurological",
    symptoms: ["Headache", "Dizziness", "Numbness", "Weakness", "Seizures"],
  },
  { key: "skin", label: "Skin", symptoms: ["Rash", "Itching", "Lesions", "Hair loss"] },
  {
    key: "endocrine",
    label: "Endocrine",
    symptoms: ["Excessive thirst", "Excessive urination", "Heat intolerance", "Cold intolerance"],
  },
  {
    key: "psychiatric",
    label: "Psychiatric",
    symptoms: ["Low mood", "Anxiety", "Poor sleep", "Poor concentration"],
  },
  {
    key: "ent",
    label: "Ear, nose and throat",
    symptoms: ["Sore throat", "Ear pain", "Nasal congestion", "Hearing loss"],
  },
  { key: "eyes", label: "Eyes", symptoms: ["Blurred vision", "Eye pain", "Redness", "Discharge"] },
];

/* ---------- Examination ---------- */

export const GENERAL_SIGNS = [
  { key: "pallor", label: "Pallor" },
  { key: "icterus", label: "Icterus" },
  { key: "cyanosis", label: "Cyanosis" },
  { key: "clubbing", label: "Clubbing" },
  { key: "lymphadenopathy", label: "Lymphadenopathy" },
  { key: "oedema", label: "Oedema" },
];

export const SYSTEMIC_EXAMS = [
  { key: "cardiovascular", label: "Cardiovascular", placeholder: "e.g. S1 S2 heard, no murmurs" },
  {
    key: "respiratory",
    label: "Respiratory",
    placeholder: "e.g. Bilateral air entry equal, no added sounds",
  },
  { key: "abdomen", label: "Abdomen", placeholder: "e.g. Soft, non-tender, no organomegaly" },
  { key: "cns", label: "Central nervous system", placeholder: "e.g. Conscious, oriented, no focal deficit" },
  { key: "musculoskeletal", label: "Musculoskeletal", placeholder: "e.g. Full range of movement" },
  { key: "other", label: "Other findings", placeholder: "Anything else examined" },
];
