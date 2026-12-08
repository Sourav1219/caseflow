/** Labels and formatting for patient data. Dates are shown in clinic time (Asia/Kolkata). */
import { nationalDigits } from "@/lib/validation";

const TIME_ZONE = "Asia/Kolkata";
export const CLINIC_TIME_ZONE = TIME_ZONE;

export const GENDERS = [
  { value: "FEMALE", label: "Female" },
  { value: "MALE", label: "Male" },
  { value: "OTHER", label: "Other" },
] as const;

export const BLOOD_GROUPS = [
  ...["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((value) => ({ value, label: value })),
  { value: "UNKNOWN", label: "Unknown" },
];

export const MARITAL_STATUSES = [
  { value: "SINGLE", label: "Single" },
  { value: "MARRIED", label: "Married" },
  { value: "DIVORCED", label: "Divorced" },
  { value: "WIDOWED", label: "Widowed" },
  { value: "OTHER", label: "Other" },
];

export const SEVERITIES = [
  { value: "MILD", label: "Mild" },
  { value: "MODERATE", label: "Moderate" },
  { value: "SEVERE", label: "Severe" },
];

export function labelOf(options: readonly { value: string; label: string }[], value: unknown): string {
  return options.find((option) => option.value === value)?.label ?? "";
}

/** "12 Mar 2026" from an ISO date or date-time. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: TIME_ZONE }).format(new Date(iso));
}

/** Today in the clinic as YYYY-MM-DD (what <input type="date"> uses). */
export function clinicToday(): string {
  return clinicDateOf(new Date());
}

/** The clinic's calendar day (YYYY-MM-DD) of a moment, as Django's `timezone.localdate`. */
export function clinicDateOf(moment: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(moment));
}

/** Digits of an Indian mobile number, dropping separators and a +91 / 91 / 0 prefix ("" if it has
 * letters). The full rule lives in `lib/validation.ts`. */
export function normalizePhone(value: string): string {
  return nationalDigits(value) ?? "";
}

export { INDIAN_MOBILE } from "@/lib/validation";
