"use client";

/** Social history is one record per patient: view it, and doctors edit it in a dialog. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, isApiError, type FieldErrors } from "@/lib/api";
import { labelOf } from "@/lib/patients/format";
import { toFormValues, toPayload, type HistoryField, type HistoryItem } from "@/lib/patients/history-config";

import { EntryDialog } from "./entry-dialog";

const options = (pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));

export const SOCIAL_FIELDS: HistoryField[] = [
  {
    name: "smoking_status",
    label: "Smoking",
    type: "select",
    required: true,
    initial: "NEVER",
    options: options([
      ["NEVER", "Never"],
      ["FORMER", "Former"],
      ["CURRENT", "Current"],
    ]),
  },
  { name: "cigarettes_per_day", label: "Cigarettes per day", type: "number", min: 0, max: 200 },
  {
    name: "alcohol",
    label: "Alcohol",
    type: "select",
    required: true,
    initial: "NEVER",
    options: options([
      ["NEVER", "Never"],
      ["OCCASIONAL", "Occasional"],
      ["REGULAR", "Regular"],
      ["FORMER", "Former"],
    ]),
  },
  {
    name: "diet",
    label: "Diet",
    type: "select",
    options: options([
      ["VEG", "Vegetarian"],
      ["NON_VEG", "Non-vegetarian"],
      ["EGG", "Eggetarian"],
      ["VEGAN", "Vegan"],
    ]),
  },
  { name: "sleep_hours", label: "Sleep (hours a night)", type: "number", min: 0, max: 24, step: 0.5 },
  {
    name: "exercise",
    label: "Exercise",
    type: "select",
    options: options([
      ["SEDENTARY", "Sedentary"],
      ["LIGHT", "Light (1-2 days/week)"],
      ["MODERATE", "Moderate (3-4 days/week)"],
      ["ACTIVE", "Active (5+ days/week)"],
    ]),
  },
  { name: "occupation_hazards", label: "Occupational hazards", type: "textarea" },
  { name: "living_situation", label: "Living situation", type: "text" },
];

type Social = Record<string, unknown> & { id: number | null };

export function SocialHistoryCard({ patientId, canEdit }: { patientId: number; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const key = ["patient", patientId, "social-history"];
  const url = `/api/patients/${patientId}/social-history/`;
  const [editing, setEditing] = useState<{
    initial: Record<string, string | boolean>;
    errors?: FieldErrors;
    message?: string;
  } | null>(null);
  const query = useQuery({ queryKey: key, queryFn: () => api.get<Social>(url), staleTime: 30_000 });

  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) => api.put<Social>(url, values),
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Social>(key);
      queryClient.setQueryData<Social>(key, { ...previous, id: previous?.id ?? -1, ...values });
      return { previous };
    },
    onError: (error, values, context) => {
      queryClient.setQueryData(key, context?.previous);
      const message = isApiError(error) ? error.detail : "Can't reach the server.";
      toast.error(`Not saved: ${message}`);
      setEditing({
        initial: toFormValues(SOCIAL_FIELDS, { ...values, id: 0 } as HistoryItem),
        errors: isApiError(error) ? error.errors : undefined,
        message,
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const data = query.data;
  const shown = data?.id
    ? SOCIAL_FIELDS.map((field) => {
        const value = data[field.name];
        if (value === null || value === undefined || value === "") return null;
        return [field.label, field.options ? labelOf(field.options, value) : String(value)] as const;
      }).filter((row) => row !== null)
    : [];

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-xl">Social history</h3>
          {canEdit && data ? (
            <Button
              variant="outline"
              size="sm"
              aria-label="Edit social history"
              onClick={() =>
                setEditing({
                  initial: toFormValues(SOCIAL_FIELDS, data.id ? (data as HistoryItem) : undefined),
                })
              }
            >
              <PencilIcon /> Edit
            </Button>
          ) : null}
        </div>
        {query.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : query.isError ? (
          <p className="text-sm text-alert-foreground">Couldn&apos;t load social history.</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-ink-muted">Not recorded yet.</p>
        ) : (
          <dl className="divide-y divide-line-soft text-sm">
            {shown.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="text-right text-ink-heading">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </CardContent>

      {editing ? (
        <EntryDialog
          title="Edit social history"
          fields={SOCIAL_FIELDS}
          initial={editing.initial}
          errors={editing.errors}
          message={editing.message}
          visible={(field, values) =>
            field.name !== "cigarettes_per_day" || values.smoking_status !== "NEVER"
          }
          onClose={() => setEditing(null)}
          onSubmit={(values) => {
            const payload = toPayload(SOCIAL_FIELDS, values);
            if (payload.smoking_status === "NEVER") payload.cigarettes_per_day = null;
            save.mutate(payload);
            setEditing(null);
          }}
        />
      ) : null}
    </Card>
  );
}
