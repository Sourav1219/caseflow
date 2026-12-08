/** The editable history lists: their API path, form fields and how one entry reads. */
import { z } from "zod";

import { clinicToday, formatDate, labelOf, SEVERITIES } from "./format";

export type FieldType = "text" | "textarea" | "number" | "date" | "select" | "checkbox";

export interface HistoryField {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: { value: string; label: string }[];
  /** For number fields. */
  min?: number;
  max?: number;
  step?: number;
  /** Starting value for a new entry. */
  initial?: string | boolean;
}

export type HistoryValue = string | number | boolean | null;
export type HistoryItem = { id: number } & Record<string, unknown>;

export interface HistoryResource {
  /** Path segment under /api/patients/{id}/. */
  path: string;
  title: string;
  singular: string;
  empty: string;
  fields: HistoryField[];
  /** Main line and the details under it. */
  summarise: (item: HistoryItem) => { title: string; details: (string | false | null | undefined)[] };
}

export const CONDITION_STATUS = [
  { value: "ACTIVE", label: "Active" },
  { value: "RESOLVED", label: "Resolved" },
];

export const RELATIONS = [
  "FATHER",
  "MOTHER",
  "BROTHER",
  "SISTER",
  "SON",
  "DAUGHTER",
  "GRANDFATHER",
  "GRANDMOTHER",
  "UNCLE",
  "AUNT",
  "OTHER",
].map((value) => ({ value, label: value[0] + value.slice(1).toLowerCase() }));

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const year = { type: "number" as const, min: 1900, max: new Date().getFullYear() };

export const ALLERGIES: HistoryResource = {
  path: "allergies",
  title: "Allergies",
  singular: "allergy",
  empty: "No known allergies.",
  fields: [
    { name: "substance", label: "Substance", type: "text", required: true },
    { name: "reaction", label: "Reaction", type: "text" },
    {
      name: "severity",
      label: "Severity",
      type: "select",
      options: SEVERITIES,
      required: true,
      initial: "MILD",
    },
  ],
  summarise: (item) => ({
    title: str(item.substance),
    details: [labelOf(SEVERITIES, item.severity), str(item.reaction)],
  }),
};

export const HISTORY: HistoryResource[] = [
  {
    path: "conditions",
    title: "Past conditions",
    singular: "condition",
    empty: "No past conditions recorded.",
    fields: [
      { name: "condition", label: "Condition", type: "text", required: true },
      { name: "diagnosed_year", label: "Year diagnosed", ...year },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: CONDITION_STATUS,
        required: true,
        initial: "ACTIVE",
      },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    summarise: (item) => ({
      title: str(item.condition),
      details: [
        labelOf(CONDITION_STATUS, item.status),
        item.diagnosed_year ? `since ${str(item.diagnosed_year)}` : null,
        str(item.notes),
      ],
    }),
  },
  {
    path: "surgeries",
    title: "Surgeries",
    singular: "surgery",
    empty: "No surgeries recorded.",
    fields: [
      { name: "procedure", label: "Procedure", type: "text", required: true },
      { name: "year", label: "Year", ...year },
      { name: "hospital", label: "Hospital", type: "text" },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    summarise: (item) => ({
      title: str(item.procedure),
      details: [str(item.year), str(item.hospital), str(item.notes)],
    }),
  },
  {
    path: "family-history",
    title: "Family history",
    singular: "family history entry",
    empty: "No family history recorded.",
    fields: [
      { name: "relation", label: "Relation", type: "select", options: RELATIONS, required: true },
      { name: "condition", label: "Condition", type: "text", required: true },
      { name: "age_at_onset", label: "Age at onset", type: "number", min: 0, max: 120 },
      { name: "is_deceased", label: "This relative has died", type: "checkbox", initial: false },
    ],
    summarise: (item) => ({
      title: `${labelOf(RELATIONS, item.relation)}: ${str(item.condition)}`,
      details: [
        item.age_at_onset ? `from age ${str(item.age_at_onset)}` : null,
        item.is_deceased ? "deceased" : null,
      ],
    }),
  },
  {
    path: "medications",
    title: "Medications",
    singular: "medication",
    empty: "No long-term medicines recorded.",
    fields: [
      { name: "name", label: "Medicine", type: "text", required: true },
      { name: "dose", label: "Dose", type: "text" },
      { name: "frequency", label: "Frequency", type: "text" },
      { name: "started_on", label: "Started on", type: "date" },
      { name: "is_current", label: "Still taking it", type: "checkbox", initial: true },
    ],
    summarise: (item) => ({
      title: [str(item.name), str(item.dose)].filter(Boolean).join(" "),
      details: [
        item.is_current ? "Current" : "Stopped",
        str(item.frequency),
        item.started_on ? `since ${formatDate(str(item.started_on))}` : null,
      ],
    }),
  },
  {
    path: "immunizations",
    title: "Immunizations",
    singular: "immunization",
    empty: "No immunizations recorded.",
    fields: [
      { name: "vaccine", label: "Vaccine", type: "text", required: true },
      { name: "date_given", label: "Date given", type: "date" },
    ],
    summarise: (item) => ({
      title: str(item.vaccine),
      details: [item.date_given ? formatDate(str(item.date_given)) : "Date unknown"],
    }),
  },
];

/** Year fields in history (Django's HistoryDateRules.check_year). */
export const YEAR_FIELDS = new Set(["diagnosed_year", "year"]);

/** A history year: from the year of birth (or 1900) to this year, Django's message. */
export function historyYearError(raw: string, born?: string | null): string | null {
  const text = raw.trim();
  if (text === "") return null;
  const value = Number(text);
  const now = Number(clinicToday().slice(0, 4));
  const first = Math.max(1900, born ? Number(born.slice(0, 4)) : 1900);
  if (!Number.isInteger(value) || value < first || value > now)
    return `Enter a year from ${first} to ${now}.`;
  return null;
}

/** A history date: not in the future, not before birth, 1900 or later (Django's messages). */
export function historyDateError(raw: string, born?: string | null): string | null {
  const text = raw.trim();
  if (text === "") return null;
  if (text > clinicToday()) return "This date can't be in the future.";
  if (born && text < born) return "This date is before the patient was born.";
  if (text < "1900-01-01") return "Enter a year of 1900 or later.";
  return null;
}

/** zod schema for a resource's dialog. Inputs hold strings (booleans for checkboxes). `born` (the
 * patient's date of birth) gives the same year and date limits Django uses (audit VAL-08). */
export function historySchema(fields: HistoryField[], born?: string | null) {
  return z.object(
    Object.fromEntries(
      fields.map((field) => {
        if (field.type === "checkbox") return [field.name, z.boolean()];
        let rule: z.ZodType<string, string> = z.string().trim();
        if (field.required) rule = rule.refine((value) => value !== "", `${field.label} is required.`);
        if (YEAR_FIELDS.has(field.name)) {
          return [
            field.name,
            rule.superRefine((value, ctx) => {
              const error = historyYearError(value, born);
              if (error) ctx.addIssue({ code: "custom", message: error });
            }),
          ];
        }
        if (field.type === "number") {
          const { min = 0, max = Number.MAX_SAFE_INTEGER } = field;
          rule = rule.refine(
            (value) => value === "" || (Number(value) >= min && Number(value) <= max),
            `Enter a number from ${min} to ${max}.`,
          );
        }
        if (field.type === "date") {
          return [
            field.name,
            rule.superRefine((value, ctx) => {
              const error = historyDateError(value, born);
              if (error) ctx.addIssue({ code: "custom", message: error });
            }),
          ];
        }
        return [field.name, rule];
      }),
    ),
  );
}

export function toFormValues(fields: HistoryField[], item?: HistoryItem): Record<string, string | boolean> {
  return Object.fromEntries(
    fields.map((field) => {
      if (field.type === "checkbox") return [field.name, Boolean(item ? item[field.name] : field.initial)];
      return [field.name, item ? str(item[field.name]) : str(field.initial)];
    }),
  );
}

/** Empty numbers and dates are sent as null. */
export function toPayload(
  fields: HistoryField[],
  values: Record<string, unknown>,
): Record<string, HistoryValue> {
  return Object.fromEntries(
    fields.map((field) => {
      const value = values[field.name] as string | boolean;
      if (field.type === "number") return [field.name, value === "" ? null : Number(value)];
      if (field.type === "date") return [field.name, value === "" ? null : value];
      return [field.name, value];
    }),
  );
}
