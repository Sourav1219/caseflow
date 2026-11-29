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
