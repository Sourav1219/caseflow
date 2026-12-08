"use client";

/** Step 2: chief complaints. Several rows (text with suggestions, duration value + unit); drag the
 * handle to reorder (motion's Reorder, which also works by touch). Saves the whole list.
 * The follow-up wizard reuses it for new complaints (`startEmpty`: no row until one is added). */
import { GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Reorder, useDragControls } from "motion/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LIST_LIMITS } from "@/lib/validation";
import { COMPLAINT_SUGGESTIONS, DURATION_UNITS } from "@/lib/visits/clinical";
import type { DurationUnit, VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { NativeSelect, StepCard } from "../fields";
import { useSaveVisit } from "../use-visit";

interface Row {
  key: string;
  complaint: string;
  duration: string;
  unit: DurationUnit | "";
}

let counter = 0;
const newKey = () => `c${Date.now().toString(36)}${(counter += 1)}`;

const blankRow = (): Row => ({ key: newKey(), complaint: "", duration: "", unit: "DAYS" });

const MAX_DURATION = 999;

/** Why a duration can't be saved (Django's messages), or null. Never rounded or dropped (audit VAL-05:
 * 0 used to be saved as "no duration" while the box still showed 0). */
export function durationError(raw: string): string | null {
  const text = raw.trim();
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isInteger(value)) return "Enter a whole number.";
  if (value < 1) return "Enter 1 or more, or leave it empty.";
  if (value > MAX_DURATION) return `Enter ${MAX_DURATION} or less.`;
  return null;
}

export function ComplaintsStep({
  visit,
  title = "Chief complaints",
  description = "In the patient's words, most important first. Drag the handle to reorder.",
  startEmpty = false,
}: {
  visit: VisitDetail;
  title?: string;
  description?: string;
  startEmpty?: boolean;
}) {
  const { schedule, hold, recall } = useAutosave();
  const save = useSaveVisit(visit.id);
  const [rows, setRows] = useState<Row[]>(() => {
    const kept = recall<Row[]>("chief_complaints"); // held back last time: it couldn't be saved
    if (kept) return kept;
    const saved = (visit.chief_complaints ?? []).map((item) => ({
      key: newKey(),
      complaint: item.complaint,
      duration: item.duration_value == null ? "" : String(item.duration_value),
      unit: (item.duration_unit || "") as DurationUnit | "",
    }));
    return saved.length || startEmpty ? saved : [blankRow()];
  });

  const commit = (next: Row[]) => {
    setRows(next);
    const invalid = next.filter((row) => row.complaint.trim() && durationError(row.duration));
    if (invalid.length) {
      const names = invalid.map((row) => row.complaint.trim()).join(", ");
      hold("chief_complaints", `Complaints: check how long for ${names}.`, next);
      return;
    }
    hold("chief_complaints", null);
    const payload = next
      .filter((row) => row.complaint.trim())
      .map((row) => {
        const value = row.duration.trim() ? Number(row.duration) : null;
        return {
          complaint: row.complaint.trim(),
          duration_value: value,
          duration_unit: value === null ? ("" as const) : row.unit || ("DAYS" as const),
        };
      });
    schedule("chief_complaints", () => save({ chief_complaints: payload }));
  };

  const update = (key: string, patch: Partial<Row>) =>
    commit(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  return (
    <StepCard
      title={title}
      description={description}
      action={
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={rows.length >= LIST_LIMITS.chiefComplaints}
          title={
            rows.length >= LIST_LIMITS.chiefComplaints
              ? `${LIST_LIMITS.chiefComplaints} complaints is the most`
              : undefined
          }
          onClick={() => setRows([...rows, blankRow()])}
        >
          <PlusIcon /> Add complaint
        </Button>
      }
    >
      <datalist id="complaint-suggestions">
        {COMPLAINT_SUGGESTIONS.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      {rows.length ? null : <p className="text-sm text-ink-muted">No new complaints.</p>}
      <Reorder.Group axis="y" values={rows} onReorder={commit} className="space-y-2">
        {rows.map((row, index) => (
          <ComplaintRow
            key={row.key}
            row={row}
            index={index}
            onChange={(patch) => update(row.key, patch)}
            onRemove={
              rows.length > 1 || startEmpty
                ? () => commit(rows.filter((item) => item.key !== row.key))
                : undefined
            }
          />
        ))}
      </Reorder.Group>
    </StepCard>
  );
}

function ComplaintRow({
  row,
  index,
  onChange,
  onRemove,
}: {
  row: Row;
  index: number;
  onChange: (patch: Partial<Row>) => void;
  onRemove?: () => void;
}) {
  const controls = useDragControls();
  const error = row.complaint.trim() ? durationError(row.duration) : null;
  return (
    <Reorder.Item
      value={row}
      dragListener={false}
      dragControls={controls}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-line-soft bg-card p-2 sm:grid-cols-[auto_minmax(0,1fr)_5rem_7.5rem_auto]"
    >
      <button
        type="button"
        aria-label={`Drag to reorder complaint ${index + 1}`}
        onPointerDown={(event) => controls.start(event)}
        className="grid size-8 cursor-grab touch-none place-items-center rounded-sm text-ink-muted hover:bg-subtle active:cursor-grabbing"
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <Input
        aria-label={`Complaint ${index + 1}`}
        list="complaint-suggestions"
        placeholder="e.g. Fever"
        value={row.complaint}
        onChange={(event) => onChange({ complaint: event.target.value })}
      />
      <Input
        aria-label={`Duration of complaint ${index + 1}`}
        type="number"
        min={1}
        inputMode="numeric"
        placeholder="For"
        value={row.duration}
        onChange={(event) => onChange({ duration: event.target.value })}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `duration-error-${row.key}` : undefined}
        className="col-start-2 font-mono sm:col-start-auto"
      />
      <NativeSelect
        aria-label={`Duration unit of complaint ${index + 1}`}
        value={row.unit || "DAYS"}
        onChange={(event) => onChange({ unit: event.target.value as DurationUnit })}
        className="col-start-2 sm:col-start-auto"
      >
        {DURATION_UNITS.map((unit) => (
          <option key={unit.value} value={unit.value}>
            {unit.label}
          </option>
        ))}
      </NativeSelect>
      {onRemove ? (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={`Remove complaint ${index + 1}`}
          onClick={onRemove}
          className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto"
        >
          <Trash2Icon />
        </Button>
      ) : (
        <span className="hidden sm:block sm:size-8" />
      )}
      {error ? (
        <p
          id={`duration-error-${row.key}`}
          role="alert"
          className="col-span-full col-start-2 text-xs text-status-urgent-text sm:col-start-2"
        >
          {error}
        </p>
      ) : null}
    </Reorder.Item>
  );
}
