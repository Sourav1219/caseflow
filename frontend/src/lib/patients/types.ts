/** Shapes used by the patient screens, taken from the generated API schema. */
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type Patient = Schemas["Patient"];
export type PatientCreated = Schemas["PatientCreated"];
export type PatientRow = Schemas["PatientList"];
export type Allergy = Schemas["Allergy"];
export type Vitals = Schemas["Vitals"];
export type DuplicateMatch = Schemas["DuplicateMatch"];
export type PortalLogin = Schemas["PortalLogin"];
export type ClinicSettings = Schemas["ClinicSettings"];

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
