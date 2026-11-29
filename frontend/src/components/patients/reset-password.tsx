"use client";

/** Reception/admin: issue a new temporary portal password and show it once. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, isApiError } from "@/lib/api";
import type { Patient, PortalLogin } from "@/lib/patients/types";

import { PortalCredentials } from "./portal-credentials";

export function ResetPortalPassword({ patient }: { patient: Patient }) {
  const queryClient = useQueryClient();
  const [login, setLogin] = useState<PortalLogin | null>(null);
  // Forget the password when the page is left (Next.js keeps visited pages alive).
  useLayoutEffect(() => () => setLogin(null), []);

  const reset = useMutation({
    mutationFn: () => api.post<PortalLogin>(`/api/patients/${patient.id}/reset-portal-password/`),
    onSuccess: (result) => {
      setLogin(result);
      queryClient.setQueryData<Patient>(["patient", patient.id], (current) =>
        current ? { ...current, portal_username: result.username } : current,
      );
    },
    onError: (error) => toast.error(isApiError(error) ? error.detail : "Can't reach the server."),
  });
  const existing = Boolean(patient.portal_username);

  return (
    <>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm" loading={reset.isPending}>
            <KeyRoundIcon /> {existing ? "Reset portal password" : "Create portal login"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {existing ? "Reset the portal password?" : "Create a portal login?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {existing
                ? "The current password stops working and the patient is signed out. A temporary password is shown once."
                : "The patient gets a username and a temporary password, shown once."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => reset.mutate()}>
              {existing ? "Reset password" : "Create login"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={login !== null} onOpenChange={(open) => !open && setLogin(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New portal login</DialogTitle>
            <DialogDescription>For {patient.full_name}.</DialogDescription>
          </DialogHeader>
          {login ? (
            <PortalCredentials
              data={{ ...login, patientName: patient.full_name, patientId: patient.patient_id }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
