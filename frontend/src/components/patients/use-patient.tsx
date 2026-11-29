"use client";

/** One patient record. Every fetch is logged as a view in the audit log, so it isn't refetched idly. */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { api, type ApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import type { Patient } from "@/lib/patients/types";

/** `id` 0 (not known yet) waits instead of fetching. */
export function usePatient(id: number) {
  return useQuery<Patient, ApiError>({
    queryKey: ["patient", id],
    queryFn: () => api.get<Patient>(`/api/patients/${id}/`),
    enabled: id > 0,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });
}

export function PatientLoadError({ error }: { error: ApiError }) {
  const access = usePatientAccess();
  return (
    <Empty className="rounded-lg border border-line bg-card py-14">
      <EmptyHeader>
        <EmptyTitle>{error.status === 404 ? "Patient not found" : "Couldn't load this patient"}</EmptyTitle>
        <EmptyDescription>
          {error.status === 404 ? "The record may have been removed, or the address is wrong." : error.detail}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href={access.list}>Back to patients</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
