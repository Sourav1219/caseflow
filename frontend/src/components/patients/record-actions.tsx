"use client";

/**
 * Admin only: archive, restore or permanently delete a patient record.
 * Archiving hides the record from doctors and reception, switches off the portal login and cancels
 * upcoming bookings; nothing is deleted and it can be restored. A permanent delete is only possible
 * for records without medical data (Django decides: `can_delete`), e.g. a duplicate registration,
 * and asks for the patient ID to be typed.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArchiveIcon, ArchiveRestoreIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, isApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { formatDate } from "@/lib/patients/format";
import type { Patient } from "@/lib/patients/types";

type Dialog = "archive" | "delete" | null;

const failed = (error: unknown) => toast.error(isApiError(error) ? error.detail : "Can't reach the server.");

export function RecordActions({ patient }: { patient: Patient }) {
  const access = usePatientAccess();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<Dialog>(null);
  const [typed, setTyped] = useState("");
  const archived = Boolean(patient.archived_at);

  const changed = (next: Patient) => {
    queryClient.setQueryData(["patient", patient.id], next);
    void queryClient.invalidateQueries({ queryKey: ["patients"] });
  };
  const archive = useMutation({
    mutationFn: () => api.post<Patient>(`/api/patients/${patient.id}/archive/`),
    onSuccess: (next) => {
      changed(next);
      setOpen(null);
      toast.success(`${patient.full_name} was archived.`);
    },
    onError: failed,
  });
  const restore = useMutation({
    mutationFn: () => api.post<Patient>(`/api/patients/${patient.id}/restore/`),
    onSuccess: (next) => {
      changed(next);
      toast.success(`${patient.full_name} was restored.`);
    },
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/api/patients/${patient.id}/`),
    onSuccess: () => {
      setOpen(null);
      toast.success(`${patient.patient_id} was deleted permanently.`);
      router.push(access.list);
      queryClient.removeQueries({ queryKey: ["patient", patient.id] });
      void queryClient.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: failed,
  });

  const show = (dialog: Dialog) => {
    setTyped("");
    setOpen(dialog);
  };

  return (
    <>
      {archived ? (
        <Button size="sm" loading={restore.isPending} onClick={() => restore.mutate()}>
          <ArchiveRestoreIcon /> Restore
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={() => show("archive")}>
          <ArchiveIcon /> Archive
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => show("delete")}>
        <Trash2Icon /> Delete
      </Button>

      <AlertDialog open={open === "archive"} onOpenChange={(value) => !value && setOpen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {patient.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Nothing is deleted, and you can restore the record at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-body">
            <li>Doctors and reception no longer see this patient anywhere.</li>
            <li>The patient can&apos;t sign in to the portal.</li>
            <li>Requested and confirmed appointments from today on are cancelled.</li>
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep active</AlertDialogCancel>
            <Button loading={archive.isPending} onClick={() => archive.mutate()}>
              <ArchiveIcon /> Archive patient
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={open === "delete"} onOpenChange={(value) => !value && setOpen(null)}>
        <AlertDialogContent>
          {patient.can_delete ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {patient.full_name} permanently?</AlertDialogTitle>
                <AlertDialogDescription>
                  This record has no medical data. It is removed for good, with its appointments, portal login
                  and photo. The audit log keeps only the patient ID. This can&apos;t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-2">
                <Label htmlFor="confirm-delete">
                  Type <span className="font-mono font-semibold text-ink-heading">{patient.patient_id}</span>{" "}
                  to confirm
                </Label>
                <Input
                  id="confirm-delete"
                  autoComplete="off"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  className="font-mono"
                />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  variant="destructive"
                  disabled={typed.trim().toUpperCase() !== patient.patient_id}
                  loading={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  <Trash2Icon /> Delete permanently
                </Button>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>This record can&apos;t be deleted</AlertDialogTitle>
                <AlertDialogDescription>
                  {patient.full_name} has medical records (visits or documents). Medical records must be kept,
                  so the patient can only be archived
                  {archived ? `, which was done on ${formatDate(patient.archived_at)}.` : "."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Close</AlertDialogCancel>
                {archived ? null : (
                  <Button onClick={() => show("archive")}>
                    <ArchiveIcon /> Archive instead
                  </Button>
                )}
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
