"use client";

/**
 * The prescription, part of the plan step (full and follow-up wizard). Each row: medicine (catalogue
 * search or free text), dose, frequency, timing, duration and instructions; drag to reorder,
 * duplicate or delete. It autosaves like every other section: the prescription is created with the
 * first medicine and removed with the last. A medicine whose name contains an allergy substance gets
 * a coral warning.
 */
import { useQueryClient } from "@tanstack/react-query";
import { CopyIcon, GripVerticalIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { AnimatePresence, Reorder, useDragControls } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { usePatient } from "@/components/patients/use-patient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAutosave } from "@/components/visits/autosave";
import { StepCard } from "@/components/visits/fields";
import { visitKey } from "@/components/visits/use-visit";
import { api, isApiError } from "@/lib/api";
import { labelOf, SEVERITIES } from "@/lib/patients/format";
import type { Allergy, Paginated } from "@/lib/patients/types";
import {
  allergyMatches,
  DURATIONS,
  FREQUENCIES,
  daysError,
  FREQUENCY_MESSAGE,
  isFrequency,
  TIMINGS,
  type Prescription,
  type PrescriptionItem,
  type PrescriptionTemplate,
  type Timing,
} from "@/lib/prescriptions/rx";
import type { VisitDetail } from "@/lib/visits/types";
import { cn } from "@/lib/utils";
import { LIST_LIMITS } from "@/lib/validation";

import { DrugSearch } from "./drug-search";
import { ApplyTemplateMenu, SaveTemplateButton } from "./template-menus";

interface Row {
  key: string;
  drug: number | null;
  name: string;
  generic: string;
  dose: string;
  frequency: string;
  custom: boolean;
  timing: Timing;
  days: string;
  instructions: string;
}

let counter = 0;
const newKey = () => `rx${Date.now().toString(36)}${(counter += 1)}`;

const blankRow = (): Row => ({
  key: newKey(),
  drug: null,
  name: "",
  generic: "",
  dose: "",
  frequency: "",
  custom: false,
  timing: "AFTER_FOOD",
  days: "",
  instructions: "",
});

const toRow = (item: PrescriptionItem): Row => ({
  key: newKey(),
  drug: item.drug ?? null,
  name: item.drug_name ?? "",
  generic: item.generic_name ?? "",
  dose: item.dose ?? "",
  frequency: item.frequency ?? "",
  custom: Boolean(item.frequency) && !(FREQUENCIES as readonly string[]).includes(item.frequency ?? ""),
  timing: item.timing ?? "AFTER_FOOD",
  days: item.duration_days ? String(item.duration_days) : "",
  instructions: item.instructions ?? "",
});

/** Rows with a medicine, as the API takes them. */
const toItems = (rows: Row[]) =>
  rows
    .filter((row) => row.name.trim())
    .map((row) => ({
      drug: row.drug,
      drug_name: row.name.trim(),
      dose: row.dose.trim(),
      frequency: row.frequency.trim(),
      timing: row.timing,
      duration_days: row.days.trim() ? Number(row.days) : null, // checked by daysError first
      instructions: row.instructions.trim(),
    }));

export function PrescriptionBuilder({ visit }: { visit: VisitDetail }) {
  const { schedule, flush, hold, recall } = useAutosave();
  const queryClient = useQueryClient();
  const patient = usePatient(visit.patient);
  // Rows held back last time (something couldn't be saved) come back as they were (audit VAL-06).
  const [rows, setRows] = useState<Row[]>(
    () => recall<Row[]>("prescription") ?? (visit.prescription_items ?? []).map(toRow),
  );
  const [applying, setApplying] = useState(false);

  /** The visit's prescription id. Asks the server if the cached visit doesn't know one yet, so two
   * saves can never both try to create it. */
  const findId = async () => {
    const cached = queryClient.getQueryData<VisitDetail>(visitKey(visit.id))?.prescription_id;
    if (cached) return cached;
    const page = await api.get<Paginated<Prescription>>("/api/prescriptions/", {
      params: { visit: visit.id },
    });
    return page.results[0]?.id ?? null;
  };

  const remember = (id: number | null, items: PrescriptionItem[]) =>
    queryClient.setQueryData<VisitDetail>(visitKey(visit.id), (current) =>
      current ? { ...current, prescription_id: id, prescription_items: items } : current,
    );

  const save = async (next: Row[]) => {
    const items = toItems(next);
    const id = await findId();
    if (!items.length) {
      if (id) await api.delete(`/api/prescriptions/${id}/`);
      remember(null, []);
      return;
    }
    const saved = id
      ? await api.patch<Prescription>(`/api/prescriptions/${id}/`, { items })
      : await api.post<Prescription>("/api/prescriptions/", { visit: visit.id, items });
    remember(saved.id, saved.items ?? []);
  };

  const commit = (next: Row[]) => {
    setRows(next);
    // A frequency or a number of days Django would refuse isn't sent; the message shows under it
    // until corrected, and Complete waits for it.
    const invalid = next.filter(
      (row) => row.name.trim() && (!isFrequency(row.frequency) || daysError(row.days)),
    );
    if (invalid.length) {
      const names = invalid.map((row) => row.name.trim()).join(", ");
      hold("prescription", `Prescription: check ${names}.`, next);
      return;
    }
    hold("prescription", null);
    schedule("prescription", () => save(next));
  };
  const update = (key: string, patch: Partial<Row>) =>
    commit(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const apply = async (template: PrescriptionTemplate) => {
    setApplying(true);
    try {
      if (!(await flush())) {
        toast.error("Some changes couldn't be saved yet. Try again.");
        return;
      }
      const id =
        (await findId()) ??
        (await api.post<Prescription>("/api/prescriptions/", { visit: visit.id, items: [] })).id;
      const before = toItems(rows).length;
      const result = await api.post<Prescription>(`/api/prescriptions/${id}/apply-template/`, {
        template: template.id,
      });
      remember(result.id, result.items ?? []);
      setRows((result.items ?? []).map(toRow));
      const added = (result.items?.length ?? 0) - before;
      toast.success(
        added > 0
          ? `Added ${added} from "${template.name}".`
          : `Everything in "${template.name}" is already prescribed.`,
      );
    } catch (error) {
      toast.error(isApiError(error) ? error.detail : "The template couldn't be applied.");
    } finally {
      setApplying(false);
    }
  };

  const allergies = patient.data?.allergies ?? [];

  return (
    <StepCard
      title="Prescription"
      description="Drag the handle to reorder. Leave empty if no medicine is needed."
      action={
        <div className="flex flex-wrap gap-2">
          <ApplyTemplateMenu onApply={apply} />
          <SaveTemplateButton items={toItems(rows)} />
        </div>
      }
    >
      <Reorder.Group axis="y" values={rows} onReorder={commit} className="space-y-3" aria-busy={applying}>
        <AnimatePresence initial={false}>
          {rows.map((row, index) => (
            <MedicineRow
              key={row.key}
              row={row}
              number={index + 1}
              matches={allergyMatches(allergies, row.name, row.generic)}
              onChange={(patch) => update(row.key, patch)}
              onDuplicate={() =>
                rows.length < LIST_LIMITS.prescriptionItems &&
                commit([...rows.slice(0, index + 1), { ...row, key: newKey() }, ...rows.slice(index + 1)])
              }
              onRemove={() => commit(rows.filter((item) => item.key !== row.key))}
            />
          ))}
        </AnimatePresence>
      </Reorder.Group>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={rows.length >= LIST_LIMITS.prescriptionItems}
          title={
            rows.length >= LIST_LIMITS.prescriptionItems
              ? `${LIST_LIMITS.prescriptionItems} medicines is the most`
              : undefined
          }
          onClick={() => setRows([...rows, blankRow()])}
        >
          <PlusIcon /> Add medicine
        </Button>
        {allergies.length ? (
          <p className="text-xs text-ink-muted">
            Allergy warnings match names only, not drug classes. Check the allergy list yourself.
          </p>
        ) : null}
      </div>
    </StepCard>
  );
}

const chip = (active: boolean) =>
  cn(
    "h-8 rounded-pill border px-3 text-xs transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active
      ? "border-transparent bg-accent-soft font-medium text-accent-text"
      : "border-line-strong bg-card text-ink-muted hover:bg-subtle",
  );

function MedicineRow({
  row,
  number,
  matches,
  onChange,
  onDuplicate,
  onRemove,
}: {
  row: Row;
  number: number;
  matches: Allergy[];
  onChange: (patch: Partial<Row>) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={row}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "relative rounded-md border bg-card p-3",
        matches.length ? "border-status-urgent-text/50" : "border-line-soft",
      )}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Drag to reorder medicine ${number}`}
          onPointerDown={(event) => controls.start(event)}
          className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-ink-muted hover:bg-subtle active:cursor-grabbing"
        >
          <GripVerticalIcon className="size-4" />
        </button>
        <span aria-hidden className="font-mono text-xs text-ink-muted">
          {number}.
        </span>
        <div className="min-w-0 flex-1">
          <DrugSearch
            label={`Medicine ${number}`}
            value={row.name}
            onType={(name) => onChange({ name, drug: null, generic: "" })}
            onPick={(drug) => onChange({ name: drug.label, drug: drug.id, generic: drug.generic_name ?? "" })}
          />
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={`Duplicate medicine ${number}`}
          onClick={onDuplicate}
        >
          <CopyIcon />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={`Delete medicine ${number}`}
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>

      {matches.length ? (
        <p
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-sm bg-status-urgent-bg px-3 py-2 text-xs font-medium text-status-urgent-text"
        >
          <TriangleAlertIcon aria-hidden className="mt-px size-3.5 shrink-0" />
          Allergy: the patient is allergic to{" "}
          {matches
            .map((a) => `${a.substance} (${labelOf(SEVERITIES, a.severity ?? "MILD").toLowerCase()})`)
            .join(", ")}
          .
        </p>
      ) : null}

      <div className="mt-3 grid gap-x-4 gap-y-3 sm:pl-10">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label={`Dose of medicine ${number}`}
            placeholder="Dose, e.g. 1 tablet"
            maxLength={60}
            value={row.dose}
            onChange={(event) => onChange({ dose: event.target.value })}
            className="h-8 w-40"
          />
          <div role="group" aria-label={`Frequency of medicine ${number}`} className="flex flex-wrap gap-1.5">
            {FREQUENCIES.map((value) => {
              const active = !row.custom && row.frequency === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ frequency: active ? "" : value, custom: false })}
                  className={cn(chip(active), "font-mono")}
                >
                  {value}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={row.custom}
              onClick={() => onChange({ custom: !row.custom, frequency: "" })}
              className={chip(row.custom)}
            >
              Custom
            </button>
          </div>
          {row.custom ? (
            <Input
              aria-label={`Custom frequency of medicine ${number}`}
              aria-invalid={!isFrequency(row.frequency) || undefined}
              aria-describedby={isFrequency(row.frequency) ? undefined : `frequency-error-${row.key}`}
              placeholder="e.g. 1-1-0-1, weekly"
              maxLength={20}
              value={row.frequency}
              onChange={(event) => onChange({ frequency: event.target.value })}
              className="h-8 w-40"
            />
          ) : null}
          {row.custom && !isFrequency(row.frequency) ? (
            <p
              id={`frequency-error-${row.key}`}
              role="alert"
              className="basis-full text-xs text-status-urgent-text"
            >
              {FREQUENCY_MESSAGE}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            role="group"
            aria-label={`Timing of medicine ${number}`}
            className="inline-flex rounded-pill border border-line bg-card p-0.5"
          >
            {TIMINGS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={row.timing === option.value}
                onClick={() => onChange({ timing: option.value })}
                className={cn(
                  "h-7 rounded-pill px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  row.timing === option.value
                    ? "bg-subtle text-ink-heading shadow-highlight"
                    : "text-ink-muted hover:text-ink-heading",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div
            role="group"
            aria-label={`Duration of medicine ${number}`}
            className="flex flex-wrap items-center gap-1.5"
          >
            {DURATIONS.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={row.days === String(days)}
                onClick={() => onChange({ days: row.days === String(days) ? "" : String(days) })}
                className={chip(row.days === String(days))}
              >
                {days} d
              </button>
            ))}
            <Input
              aria-label={`Number of days for medicine ${number}`}
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              placeholder="Days"
              value={row.days}
              onChange={(event) => onChange({ days: event.target.value })}
              aria-invalid={daysError(row.days) ? true : undefined}
              aria-describedby={daysError(row.days) ? `days-error-${row.key}` : undefined}
              className="h-8 w-20 font-mono"
            />
            {daysError(row.days) ? (
              <p
                id={`days-error-${row.key}`}
                role="alert"
                className="basis-full text-xs text-status-urgent-text"
              >
                {daysError(row.days)}
              </p>
            ) : null}
          </div>
        </div>

        <Input
          aria-label={`Instructions for medicine ${number}`}
          placeholder="Instructions, e.g. with warm water"
          maxLength={255}
          value={row.instructions}
          onChange={(event) => onChange({ instructions: event.target.value })}
          className="h-8"
        />
      </div>
    </Reorder.Item>
  );
}
