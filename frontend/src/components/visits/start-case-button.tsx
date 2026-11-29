"use client";

/** "Start case" on a patient's profile (doctors): opens today's draft for this patient, or a new one
 * (POST /api/patients/{id}/visits/start/ is idempotent), then goes to the wizard. */
import { useMutation } from "@tanstack/react-query";
import { StethoscopeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/api";
import type { VisitDetail } from "@/lib/visits/types";

export function StartCaseButton({ patientId }: { patientId: number }) {
  const router = useRouter();
  const start = useMutation<VisitDetail, ApiError>({
    mutationFn: () => api.post<VisitDetail>(`/api/patients/${patientId}/visits/start/`),
    onSuccess: (visit) => router.push(`/doctor/visits/${visit.id}`),
    onError: (error) => toast.error(error.detail),
  });
  return (
    <Button size="sm" loading={start.isPending} onClick={() => start.mutate()}>
      <StethoscopeIcon /> Start case
    </Button>
  );
}
