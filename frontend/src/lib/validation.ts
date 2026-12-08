/**
 * Field rules shared by every form, mirroring Django's `apps/core/validators.py` (keep the two in step):
 * the same checks and the same messages, so a value the form accepts is one Django accepts.
 *
 * - Mobile numbers are Indian (+91): 10 digits starting with 6-9. Spaces, hyphens, dots and brackets
 *   are ignored and one leading +91, 91 or 0 is dropped; letters make it invalid.
 * - The clinic's phone may be a landline: 10 national digits starting with 2-9 (STD code + number).
 * - Personal names: letters in any script with their marks (Hindi, Tamil vowel signs), and single
 *   spaces, hyphens, apostrophes or full stops between them.
 */
import { z } from "zod";

export const MOBILE_MESSAGE = "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.";
export const CLINIC_PHONE_MESSAGE =
  "Enter a 10-digit number: a mobile, or a landline with its STD code (e.g. 080 2345 6789).";

const PHONE_CHARACTERS = /^\+?[\d\s().-]+$/;
export const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/** National digits of an Indian number, or null if it holds anything but digits and separators. */
export function nationalDigits(value: string): string | null {
  const trimmed = value.trim();
  if (!PHONE_CHARACTERS.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

/** The 10 digits Django stores, or "" when the value isn't a valid Indian mobile. */
export function normalizeMobile(value: string): string {
  const digits = nationalDigits(value);
  return digits !== null && INDIAN_MOBILE.test(digits) ? digits : "";
}

export function isClinicPhone(value: string): boolean {
  const digits = nationalDigits(value);
  return digits !== null && /^[2-9]\d{9}$/.test(digits);
}

/** zod: a required Indian mobile, output as its 10 digits. */
export const mobileField = z
  .string()
  .trim()
  .min(1, "Enter a mobile number.")
  .refine((value) => normalizeMobile(value) !== "", MOBILE_MESSAGE)
  .transform(normalizeMobile);

/** zod: an optional Indian mobile ("" when left empty). */
export const optionalMobileField = z
  .string()
  .trim()
  .refine((value) => value === "" || normalizeMobile(value) !== "", MOBILE_MESSAGE)
  .transform((value) => (value ? normalizeMobile(value) : ""));

const NAME = /^[\p{L}][\p{L}\p{M}]*(?:(?:[ '’-]|\. ?)[\p{L}][\p{L}\p{M}]*)*\.?$/u;

export function nameMessage(label: string): string {
  return `Use letters for the ${label} (spaces, hyphens, apostrophes and full stops are fine).`;
}

/** Spaces collapsed, as Django stores names. */
export const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, " ");

export function isPersonName(value: string): boolean {
  return NAME.test(collapseSpaces(value));
}

/** zod: a personal name; `required` adds "Enter the …". */
export function nameField(label: string, required = true, max = 80) {
  return z
    .string()
    .transform(collapseSpaces)
    .refine((value) => !required || value !== "", `Enter the ${label}.`)
    .refine((value) => value.length <= max, `Keep this under ${max} characters.`)
    .refine((value) => value === "" || NAME.test(value), nameMessage(label));
}

/** Trimmed and lower-cased, as Django stores emails. */
export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** The oldest age accepted (apps/core/dates.py MAX_AGE): an older date of birth is a typing mistake. */
export const MAX_AGE = 120;

/** Whole years from `born` to `today`, both YYYY-MM-DD (an age), as Django's `years_between`. */
export function yearsBetween(born: string, today: string): number {
  const [by, bm, bd] = born.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/* Limits shared with apps/core/validators.py: free text has a ceiling and visit lists a count limit. */
export const TEXT_MAX = 4000;
export const ADDRESS_MAX = 500;
export const SHORT_NOTE_MAX = 1000;
export const LIST_LIMITS = {
  chiefComplaints: 20,
  diagnoses: 20,
  bodyMap: 30,
  prescriptionItems: 30,
} as const;
export const FOLLOW_UP_MAX_DAYS = 365;
export const BOOKING_MAX_DAYS = 365;
export const PASSWORD_MAX = 128;
export const PASSWORD_MAX_MESSAGE = `Use at most ${PASSWORD_MAX} characters.`;
export const SAME_PASSWORD_MESSAGE = "Choose a password different from your current one.";

/** ICD-10 codes such as E11, E11.9 or S72.001 (Django stores them in capitals). */
const ICD10 = /^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/;
export const ICD10_MESSAGE = "Use an ICD-10 code such as E11 or E11.9, or leave it empty.";
export function icd10Error(value: string): string | null {
  const code = value.trim().toUpperCase();
  return code && !ICD10.test(code) ? ICD10_MESSAGE : null;
}

/** "YYYY-MM-DD" plus `days`. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
