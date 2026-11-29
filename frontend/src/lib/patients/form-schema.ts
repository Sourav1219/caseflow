/** zod schema for the patient form, and the conversion to the multipart body Django expects. */
import { z } from "zod";

import { clinicToday, INDIAN_MOBILE, normalizePhone } from "./format";
import type { Patient } from "./types";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

const mobile = z
  .string()
  .transform(normalizePhone)
  .refine((digits) => INDIAN_MOBILE.test(digits), "Enter a 10-digit Indian mobile number.");

const optionalMobile = z
  .string()
  .transform((value) => (value.trim() ? normalizePhone(value) : ""))
  .refine((digits) => digits === "" || INDIAN_MOBILE.test(digits), "Enter a 10-digit Indian mobile number.");

export const patientSchema = z.object({
  first_name: text(80).min(1, "Enter the first name."),
  last_name: text(80),
  date_of_birth: z
    .string()
    .min(1, "Enter the date of birth.")
    .refine((value) => value <= clinicToday(), "Date of birth can't be in the future.")
    .refine((value) => value >= "1900-01-01", "Enter a year of 1900 or later."),
  gender: z.string().min(1, "Choose a gender."),
  blood_group: z.string(),
  phone: mobile,
  email: z.union([z.literal(""), z.email("Enter a valid email address.")]),
  address: text(500),
  city: text(80),
  emergency_contact_name: text(120),
  emergency_contact_phone: optionalMobile,
  marital_status: z.string(),
  occupation: text(100),
  allergies: z.array(
    z.object({
      substance: text(120).min(1, "Name the substance, or remove this row."),
      reaction: text(200),
      severity: z.string(),
    }),
  ),
});

export type PatientFormValues = z.input<typeof patientSchema>;
export type PatientFormOutput = z.output<typeof patientSchema>;

export function defaultValues(patient?: Patient): PatientFormValues {
  return {
    first_name: patient?.first_name ?? "",
    last_name: patient?.last_name ?? "",
    date_of_birth: patient?.date_of_birth ?? "",
    gender: patient?.gender ?? "",
    blood_group: patient?.blood_group ?? "UNKNOWN",
    phone: patient?.phone ?? "",
    email: patient?.email ?? "",
    address: patient?.address ?? "",
    city: patient?.city ?? "",
    emergency_contact_name: patient?.emergency_contact_name ?? "",
    emergency_contact_phone: patient?.emergency_contact_phone ?? "",
    marital_status: patient?.marital_status ?? "",
    occupation: patient?.occupation ?? "",
    allergies: [],
  };
}

/** Multipart, because of the photo. Allergy rows use DRF's `allergies[0]substance` form. */
export function toFormData(values: PatientFormOutput, photo: File | null, isNew: boolean): FormData {
  const body = new FormData();
  const { allergies, ...fields } = values;
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  if (photo) body.append("photo", photo);
  if (isNew) {
    allergies.forEach((allergy, index) => {
      for (const [name, value] of Object.entries(allergy)) body.append(`allergies[${index}]${name}`, value);
    });
  }
  return body;
}
