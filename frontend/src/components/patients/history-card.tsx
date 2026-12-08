"use client";

/**
 * One history list as a card. Doctors add, edit and delete through dialogs; the list updates at
 * once and rolls back (reopening the dialog with the reason) if the server refuses.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, isApiError, type FieldErrors } from "@/lib/api";
import {
  toFormValues,
  toPayload,
  type HistoryItem,
  type HistoryResource,
  type HistoryValue,
} from "@/lib/patients/history-config";
import type { Patient } from "@/lib/patients/types";

import { EntryDialog } from "./entry-dialog";
import { usePatient } from "./use-patient";

type Change =
  | { kind: "create"; values: Record<string, HistoryValue> }
  | { kind: "update"; id: number; values: Record<string, HistoryValue> }
  | { kind: "delete"; id: number };

interface Editing {
  item?: HistoryItem;
  initial: Record<string, string | boolean>;
  errors?: FieldErrors;
  message?: string;
}

export function HistoryCard({
  patientId,
  resource,
  canEdit,
  initialData,
}: {
  patientId: number;
  resource: HistoryResource;
  canEdit: boolean;
  initialData?: HistoryItem[];
}) {
  const queryClient = useQueryClient();
  const patient = usePatient(patientId); // cached by the profile page: its date of birth bounds the years
  const key = ["patient", patientId, resource.path];
  const url = `/api/patients/${patientId}/${resource.path}/`;
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<HistoryItem | null>(null);

  const query = useQuery({
    queryKey: key,
    queryFn: () => api.get<HistoryItem[]>(url),
    initialData,
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (change: Change) => {
      if (change.kind === "create") return api.post(url, change.values);
      if (change.kind === "update") return api.patch(`${url}${change.id}/`, change.values);
      return api.delete(`${url}${change.id}/`);
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<HistoryItem[]>(key) ?? [];
      const next =
        change.kind === "create"
          ? [...previous, { ...change.values, id: -Date.now() }]
          : change.kind === "update"
            ? previous.map((item) => (item.id === change.id ? { ...item, ...change.values } : item))
            : previous.filter((item) => item.id !== change.id);
      queryClient.setQueryData(key, next);
      return { previous };
    },
    onError: (error, change, context) => {
      queryClient.setQueryData(key, context?.previous);
      const message = isApiError(error) ? error.detail : "Can't reach the server.";
      toast.error(`Not saved: ${message}`);
      if (change.kind !== "delete") {
        setEditing({
          item: change.kind === "update" ? { id: change.id } : undefined,
          initial: toFormValues(resource.fields, { id: 0, ...change.values }),
          errors: isApiError(error) ? error.errors : undefined,
          message,
        });
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: key });
      if (resource.path === "allergies") {
        // Keep the copy inside the patient record (and the list's allergy dot) in step.
        const allergies = queryClient.getQueryData<HistoryItem[]>(key);
        queryClient.setQueryData<Patient>(["patient", patientId], (patient) =>
          patient && allergies
            ? { ...patient, allergies: allergies as unknown as Patient["allergies"] }
            : patient,
        );
        void queryClient.invalidateQueries({ queryKey: ["patients"] });
      }
    },
  });

  const headingId = `history-${resource.path}`;

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id={headingId} className="font-display text-xl">
            {resource.title}
          </h3>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              aria-label={`Add ${resource.singular}`}
              onClick={() => setEditing({ initial: toFormValues(resource.fields) })}
            >
              <PlusIcon /> Add
            </Button>
          ) : null}
        </div>

        {query.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : query.isError ? (
          <p className="text-sm text-alert-foreground">
            Couldn&apos;t load this list.{" "}
            <button type="button" className="underline" onClick={() => void query.refetch()}>
              Try again
            </button>
          </p>
        ) : query.data.length === 0 ? (
          <p className="text-sm text-ink-muted">{resource.empty}</p>
        ) : (
          <ul aria-labelledby={headingId} className="divide-y divide-line-soft">
            {query.data.map((item) => {
              const { title, details } = resource.summarise(item);
              const saving = item.id < 0;
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words text-ink-heading">{title}</p>
                    <p className="text-xs break-words text-ink-muted">
                      {details.filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {canEdit && !saving ? (
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${title}`}
                        onClick={() => setEditing({ item, initial: toFormValues(resource.fields, item) })}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${title}`}
                        onClick={() => setRemoving(item)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  ) : saving ? (
                    <span className="text-xs text-ink-muted">Saving…</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      {editing ? (
        <EntryDialog
          title={`${editing.item ? "Edit" : "Add"} ${resource.singular}`}
          born={patient.data?.date_of_birth}
          fields={resource.fields}
          initial={editing.initial}
          errors={editing.errors}
          message={editing.message}
          onClose={() => setEditing(null)}
          onSubmit={(values) => {
            const payload = toPayload(resource.fields, values);
            mutation.mutate(
              editing.item
                ? { kind: "update", id: editing.item.id, values: payload }
                : { kind: "create", values: payload },
            );
            setEditing(null);
          }}
        />
      ) : null}

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {resource.singular}?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing ? `“${resource.summarise(removing).title}” will be removed from the record.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => removing && mutation.mutate({ kind: "delete", id: removing.id })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
