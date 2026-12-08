/** Analytics overview (GET /api/analytics/overview/) and the dashboard's date ranges. */
import { useQuery } from "@tanstack/react-query";

import { api, type ApiError } from "@/lib/api";
import { addDays } from "@/lib/appointments/booking";
import { clinicToday } from "@/lib/patients/format";
import type { components } from "@/types/api";

export type Overview = components["schemas"]["Overview"];
export type Preset = 7 | 30 | 90;
export const PRESETS: Preset[] = [7, 30, 90];

export interface Range {
  /** Inclusive clinic dates, yyyy-MM-dd. */
  from: string;
  to: string;
  preset: Preset | "custom";
}

export function presetRange(days: Preset): Range {
  const to = clinicToday();
  return { from: addDays(to, -(days - 1)), to, preset: days };
}

export function useOverview(range: Range, enabled = true) {
  return useQuery<Overview, ApiError>({
    enabled,
    queryKey: ["analytics", range.from, range.to],
    queryFn: ({ signal }) =>
      api.get<Overview>("/api/analytics/overview/", { params: { from: range.from, to: range.to }, signal }),
    staleTime: 60_000,
  });
}

export const GENDER_LABEL: Record<string, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
