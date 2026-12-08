/** Staff accounts (doctors and receptionists), managed by the admin through /api/staff/. */
import { z } from "zod";

import { nameField, normalizeEmail, optionalMobileField } from "@/lib/validation";
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type Staff = Schemas["Staff"];
export type StaffCreated = Schemas["StaffCreated"];
export type StaffRole = Schemas["StaffRoleEnum"];

export const STAFF_ROLES: { value: StaffRole; label: string }[] = [
  { value: "DOCTOR", label: "Doctor" },
  { value: "RECEPTIONIST", label: "Receptionist" },
];

export const roleLabel = (role: string) => STAFF_ROLES.find((item) => item.value === role)?.label ?? role;

const shiftSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d\d:\d\d$/, "Pick a time."),
  end_time: z.string().regex(/^\d\d:\d\d$/, "Pick a time."),
});
export type Shift = z.infer<typeof shiftSchema>;

export const staffSchema = z
  .object({
    role: z.enum(["DOCTOR", "RECEPTIONIST"]),
    first_name: nameField("first name", true, 150),
    last_name: nameField("last name", false, 150),
    username: z
      .string()
      .trim()
      .min(3, "At least 3 characters.")
      .max(150)
      .regex(/^[\w.@+-]+$/, "Letters, digits and . @ + - _ only."),
    email: z.union([z.literal(""), z.email("Enter a valid email address.")]).transform(normalizeEmail),
    phone: optionalMobileField,
    qualification: z.string().trim().max(200),
    specialization: z.string().trim().max(120),
    registration_number: z.string().trim().max(50),
    schedules: z.array(shiftSchema),
  })
  .superRefine((values, context) => {
    if (values.role !== "DOCTOR") return;
    // Each shift ends after it starts; shifts on one day don't overlap (Django checks this too).
    values.schedules.forEach((shift, index) => {
      if (shift.end_time <= shift.start_time)
        context.addIssue({
          code: "custom",
          path: ["schedules", index, "end_time"],
          message: "Ends before it starts.",
        });
      const clash = values.schedules.some(
        (other, j) =>
          j !== index &&
          other.weekday === shift.weekday &&
          other.start_time < shift.end_time &&
          shift.start_time < other.end_time,
      );
      if (clash)
        context.addIssue({
          code: "custom",
          path: ["schedules", index, "start_time"],
          message: "Overlaps another shift.",
        });
    });
    if (!values.qualification)
      context.addIssue({ code: "custom", path: ["qualification"], message: "Required for doctors." });
    if (!values.registration_number)
      context.addIssue({ code: "custom", path: ["registration_number"], message: "Required for doctors." });
  });

export type StaffFormValues = z.infer<typeof staffSchema>;

export function staffDefaults(staff?: Staff): StaffFormValues {
  return {
    role: staff?.role ?? "DOCTOR",
    first_name: staff?.first_name ?? "",
    last_name: staff?.last_name ?? "",
    username: staff?.username ?? "",
    email: staff?.email ?? "",
    phone: staff?.phone ?? "",
    qualification: staff?.doctor_profile?.qualification ?? "",
    specialization: staff?.doctor_profile?.specialization ?? "",
    registration_number: staff?.doctor_profile?.registration_number ?? "",
    schedules: (staff?.schedules ?? []).map((shift) => ({
      weekday: shift.weekday,
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
    })),
  };
}

/** The JSON body for POST/PATCH /api/staff/ (the role can't change after creation). */
export function staffBody(values: StaffFormValues, editing: boolean) {
  const { qualification, specialization, registration_number, role, schedules, ...fields } = values;
  return {
    ...fields,
    ...(editing ? {} : { role }),
    ...(role === "DOCTOR"
      ? { doctor_profile: { qualification, specialization, registration_number }, schedules }
      : {}),
  };
}
