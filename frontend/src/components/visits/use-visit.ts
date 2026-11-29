"use client";

/** Data for the case wizard. Saves put the server's answer straight into the cache, so the stepper,
 * the summary rail and the review always show what is really stored. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { api, type ApiError } from "@/lib/api";
import type { Paginated } from "@/lib/patients/types";
import type {
  DraftVisit,
  VisitCompare,
  VisitDetail,
  VisitHistory,
  VisitHistoryRequest,
  VisitPatch,
  VisitRow,
  VisitSummary,
  VitalsPoint,
} from "@/lib/visits/types";

export const visitKey = (id: number) => ["visit", id] as const;
export const historyKey = (id: number) => ["visit", id, "history"] as const;

export function useVisit(id: number) {
  return useQuery<VisitDetail, ApiError>({
    queryKey: visitKey(id),
    queryFn: () => api.get<VisitDetail>(`/api/visits/${id}/`),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
}

/** PATCH only the given part of the visit and store the fresh visit. */
export function useSaveVisit(id: number) {
  const queryClient = useQueryClient();
  return useCallback(
    async (patch: VisitPatch) => {
      const visit = await api.patch<VisitDetail>(`/api/visits/${id}/`, patch);
      // The medicines are saved through their own endpoint: this response may have been built before
      // a newer prescription save, so keep what the cache already says about them.
      queryClient.setQueryData<VisitDetail>(visitKey(id), (current) =>
        current
          ? {
              ...visit,
              prescription_id: current.prescription_id,
              prescription_items: current.prescription_items,
            }
          : visit,
      );
    },
    [id, queryClient],
  );
}

export function useVisitHistory(id: number) {
  return useQuery<VisitHistory, ApiError>({
    queryKey: historyKey(id),
    queryFn: () => api.get<VisitHistory>(`/api/visits/${id}/history/`),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
}

export function useSaveHistory(id: number) {
  const queryClient = useQueryClient();
  return useCallback(
    async (body: VisitHistoryRequest) => {
      const history = await api.put<VisitHistory>(`/api/visits/${id}/history/`, body);
      queryClient.setQueryData(historyKey(id), history);
      // The visit now has history_reviewed_at (step 4 counts as done).
      queryClient.setQueryData<VisitDetail>(visitKey(id), (visit) =>
        visit ? { ...visit, history_reviewed_at: history.reviewed_at } : visit,
      );
    },
    [id, queryClient],
  );
}

/** The patient's most recent completed visit other than this one (for the summary rail). */
export function useLastVisit(patientId: number | undefined, currentId: number) {
  return useQuery<VisitRow | null, ApiError>({
    queryKey: ["patient", patientId, "last-visit", currentId],
    enabled: patientId !== undefined,
    queryFn: async () => {
      const page = await api.get<Paginated<VisitRow>>("/api/visits/", {
        params: { patient: patientId, status: "COMPLETED", ordering: "-completed_at", page_size: 2 },
      });
      return page.results.find((row) => row.id !== currentId) ?? null;
    },
    staleTime: 5 * 60_000,
  });
}

export function useDrafts() {
  return useQuery<DraftVisit[], ApiError>({
    queryKey: ["visit-drafts"],
    queryFn: () => api.get<DraftVisit[]>("/api/visits/drafts/"),
  });
}

/** Completed visits, newest first (doctors and admins). */
export function usePatientVisits(patientId: number, enabled = true) {
  return useQuery<VisitSummary[], ApiError>({
    queryKey: ["patient", patientId, "visits"],
    enabled,
    queryFn: () => api.get<VisitSummary[]>(`/api/patients/${patientId}/visits/`),
  });
}

export function useVitalsHistory(patientId: number) {
  return useQuery<VitalsPoint[], ApiError>({
    queryKey: ["patient", patientId, "vitals-history"],
    queryFn: () => api.get<VitalsPoint[]>(`/api/patients/${patientId}/vitals-history/`),
  });
}

export function useCompare(a: number, b: number) {
  return useQuery<VisitCompare, ApiError>({
    queryKey: ["visit-compare", a, b],
    enabled: a > 0 && b > 0 && a !== b,
    queryFn: () => api.get<VisitCompare>("/api/visits/compare/", { params: { a, b } }),
  });
}
