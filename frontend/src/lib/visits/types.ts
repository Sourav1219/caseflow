/** Shapes used by the case wizard, taken from the generated API schema (JSON fields typed here). */
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type VisitDetail = Schemas["VisitDetail"];
export type VisitPatch = Schemas["PatchedVisitDetailRequest"];
export type VitalsData = Schemas["Vitals"];
export type ChiefComplaint = Schemas["ChiefComplaint"];
export type PresentIllness = Schemas["PresentIllness"];
export type Diagnosis = Schemas["Diagnosis"];
export type MissingItem = Schemas["MissingItem"];
export type VisitHistory = Schemas["VisitHistory"];
export type VisitHistoryRequest = Schemas["VisitHistoryRequest"];
export type DraftVisit = Schemas["DraftVisit"];
export type VisitRow = Schemas["VisitList"];
export type DurationUnit = Schemas["DurationUnitEnum"];
export type DiagnosisKind = NonNullable<Diagnosis["kind"]>;
export type ComplaintProgress = Schemas["ComplaintProgress"];
export type ProgressStatus = Schemas["ComplaintProgressStatusEnum"];
export type VisitSummary = Schemas["VisitSummary"];
export type VisitCompare = Schemas["VisitCompare"];
export type VitalChange = Schemas["VitalChange"];
export type VitalsPoint = Schemas["VitalsPoint"];

/** review_of_systems.data: one entry per system key. */
export interface RosEntry {
  positives: string[];
  negatives: string[];
  notes: string;
}
export type RosData = Record<string, RosEntry>;

/** examination.general_findings: true = present, false = absent, missing/null = not examined. */
export type GeneralFindings = Partial<Record<string, boolean | null>>;

/** examination.body_map point; x and y are 0-1 within the silhouette's box. */
export interface BodyPoint {
  id: string;
  view: "front" | "back";
  x: number;
  y: number;
  label: string;
  pain: number | null;
}

export interface ExaminationData {
  general_examination: string;
  general_findings: GeneralFindings;
  systemic_examination: Record<string, string>;
  body_map: BodyPoint[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Read the JSON fields of an examination safely (old rows may lack some keys). */
export function readExamination(exam: VisitDetail["examination"]): ExaminationData {
  const findings = isRecord(exam?.general_findings) ? (exam.general_findings as GeneralFindings) : {};
  const systemic = isRecord(exam?.systemic_examination)
    ? Object.fromEntries(
        Object.entries(exam.systemic_examination).map(([key, value]) => [key, String(value ?? "")]),
      )
    : {};
  const points = Array.isArray(exam?.body_map) ? (exam.body_map as Partial<BodyPoint>[]) : [];
  return {
    general_examination: exam?.general_examination ?? "",
    general_findings: findings,
    systemic_examination: systemic,
    body_map: points.map((point, index) => ({
      id: point.id ?? `p${index}`,
      view: point.view === "back" ? "back" : "front",
      x: Number(point.x ?? 0.5),
      y: Number(point.y ?? 0.5),
      label: point.label ?? "",
      pain: typeof point.pain === "number" ? point.pain : null,
    })),
  };
}

export function readRos(ros: VisitDetail["review_of_systems"]): RosData {
  const data = isRecord(ros?.data) ? ros.data : {};
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      const entry = isRecord(value) ? value : {};
      return [
        key,
        {
          positives: Array.isArray(entry.positives) ? entry.positives.map(String) : [],
          negatives: Array.isArray(entry.negatives) ? entry.negatives.map(String) : [],
          notes: typeof entry.notes === "string" ? entry.notes : "",
        },
      ];
    }),
  );
}
