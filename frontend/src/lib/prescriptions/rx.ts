/** Prescription reference data shared by the builder, the review, the record and the comparison. */
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type Drug = Schemas["Drug"];
export type Prescription = Schemas["Prescription"];
export type PrescriptionItem = Schemas["PrescriptionItem"];
export type PrescriptionTemplate = Schemas["PrescriptionTemplate"];
export type Verification = Schemas["Verification"];
export type Timing = Schemas["TimingEnum"];

export const FREQUENCIES = ["1-0-0", "0-0-1", "1-0-1", "1-1-1", "SOS"] as const;

/** Doses for morning-afternoon-night (1-0-1, 1/2-0-1, optionally a bedtime dose) or a short schedule
 * in words (SOS, once a week); the same rule as Django's PrescriptionItemSerializer. */
const DOSE = String.raw`(?:\d{1,2}(?:\.5)?|½|1/2)`;
const FREQUENCY_PATTERN = new RegExp(`^${DOSE}(?:-${DOSE}){2,3}$`);
const FREQUENCY_WORDS = /^[A-Za-z][A-Za-z0-9 ./-]{0,19}$/;
export const FREQUENCY_MESSAGE =
  "Write it as morning-afternoon-night (e.g. 1-0-1) or in words (e.g. SOS, once a week).";

export const MAX_DURATION_DAYS = 365;

/** Why a number of days can't be saved (Django's message), or null. Never rounded or capped. */
export function daysError(raw: string): string | null {
  const text = raw.trim();
  if (text === "") return null;
  const days = Number(text);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DURATION_DAYS)
    return `Enter 1 to ${MAX_DURATION_DAYS} days, or leave it empty.`;
  return null;
}

export function isFrequency(value: string): boolean {
  const text = value.trim().replace(/\s+/g, " ");
  return text === "" || FREQUENCY_PATTERN.test(text) || FREQUENCY_WORDS.test(text);
}

export const TIMINGS = [
  { value: "BEFORE_FOOD", label: "Before food" },
  { value: "AFTER_FOOD", label: "After food" },
  { value: "ANY", label: "Any time" },
] as const;

export const DURATIONS = [3, 5, 7, 14, 30] as const;

/** One medicine as a line of text: "Amlodipine 5 mg (Tablet) · 1 tablet · 1-0-0 · after food · 30 days". */
export function medicineLine(
  item: Pick<
    PrescriptionItem,
    "drug_name" | "dose" | "frequency" | "timing" | "duration_days" | "instructions"
  >,
): string {
  const timing = TIMINGS.find((option) => option.value === item.timing)?.label.toLowerCase();
  const days = item.duration_days
    ? `${item.duration_days} ${item.duration_days === 1 ? "day" : "days"}`
    : null;
  return [item.drug_name, item.dose, item.frequency, timing, days, item.instructions]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The allergy substances whose name appears in the medicine's name (or generic name), ignoring case.
 * This is a name match only: it does NOT know drug classes (a penicillin allergy will not flag
 * "Amoxicillin"), so the builder says so.
 */
export function allergyMatches<T extends { substance: string }>(
  allergies: readonly T[],
  ...names: (string | undefined)[]
): T[] {
  const text = names.filter(Boolean).join(" ").toLowerCase();
  if (!text.trim()) return [];
  return allergies.filter((allergy) => {
    const substance = allergy.substance.trim().toLowerCase();
    return substance.length >= 3 && text.includes(substance);
  });
}
