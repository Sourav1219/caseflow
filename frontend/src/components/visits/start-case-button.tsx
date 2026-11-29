"use client";

/** "Start case" and "Start follow-up" on a patient's profile (doctors): opens today's draft for this
 * patient or a new one (both endpoints are idempotent), then goes to the wizard. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCwIcon, StethoscopeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/api";
import type { VisitDetail } from "@/lib/visits/types";

import { visitKey } from "./use-visit";

export function StartCaseButton({
  patientId,
  followUp = false,
  variant = "default",
}: {
  patientId: number;
  followUp?: boolean;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const start = useMutation<VisitDetail, ApiError>({
    mutationFn: () =>
      api.post<VisitDetail>(`/api/patients/${patientId}/visits/${followUp ? "follow-up" : "start"}/`),
    onSuccess: (visit) => {
      // The wizard must not open an older cached copy of this draft.
      queryClient.setQueryData(visitKey(visit.id), visit);
      void queryClient.invalidateQueries({ queryKey: ["visit-drafts"] });
      if (followUp && !visit.follow_up_form) {
        toast.info("A case is already in progress today, so it was reopened.");
      }
      router.push(`/doctor/visits/${visit.id}`);
    },
    onError: (error) => toast.error(error.detail),
  });
  const Icon = followUp ? RefreshCwIcon : StethoscopeIcon;
  return (
    <Button size="sm" variant={variant} loading={start.isPending} onClick={() => start.mutate()}>
      <Icon /> {followUp ? "Start follow-up" : "Start case"}
    </Button>
  );
}
