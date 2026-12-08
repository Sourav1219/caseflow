"use client";

/** Step 4: past, family and social history and medications, pre-filled from the patient record and
 * edited inline. Saving writes the patient's record (so it carries into future visits) and snapshots
 * it on this visit. "No change since last visit" only stamps the review. */
import { CheckCheckIcon, CheckIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { SOCIAL_FIELDS } from "@/components/patients/social-history-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { usePatient } from "@/components/patients/use-patient";
import { CONDITION_STATUS, historyYearError, RELATIONS, YEAR_FIELDS } from "@/lib/patients/history-config";
import type { VisitDetail, VisitHistory, VisitHistoryRequest } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { NativeSelect, StepCard } from "../fields";
import { useSaveHistory, useVisitHistory } from "../use-visit";

type Cell = string | boolean;
type Row = { key: string; id?: number } & Record<string, Cell | number | undefined>;

interface Column {
  name: string;
  label: string;
  type: "text" | "number" | "select" | "checkbox";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  initial?: string | boolean;
}

const LISTS: {
  name: "conditions" | "surgeries" | "family_history" | "medications";
  title: string;
  add: string;
  columns: Column[];
}[] = [
  {
    name: "conditions",
    title: "Past medical history",
    add: "Add condition",
    columns: [
      {
        name: "condition",
        label: "Condition",
        type: "text",
        required: true,
        placeholder: "e.g. Type 2 diabetes",
      },
      { name: "diagnosed_year", label: "Since", type: "number", placeholder: "Year" },
      { name: "status", label: "Status", type: "select", options: CONDITION_STATUS, initial: "ACTIVE" },
    ],
  },
  {
    name: "surgeries",
    title: "Surgical history",
    add: "Add surgery",
    columns: [
      {
        name: "procedure",
        label: "Procedure",
        type: "text",
        required: true,
        placeholder: "e.g. Appendicectomy",
      },
      { name: "year", label: "Year", type: "number", placeholder: "Year" },
      { name: "hospital", label: "Hospital", type: "text", placeholder: "Where" },
    ],
  },
  {
    name: "family_history",
    title: "Family history",
    add: "Add family member",
    columns: [
      {
        name: "relation",
        label: "Relation",
        type: "select",
        options: RELATIONS,
        required: true,
        initial: "FATHER",
      },
      {
        name: "condition",
        label: "Condition",
        type: "text",
        required: true,
        placeholder: "e.g. Hypertension",
      },
      { name: "age_at_onset", label: "Age at onset", type: "number", placeholder: "Age" },
      { name: "is_deceased", label: "Deceased", type: "checkbox", initial: false },
    ],
  },
  {
    name: "medications",
    title: "Current and past medications",
    add: "Add medication",
    columns: [
      { name: "name", label: "Medicine", type: "text", required: true, placeholder: "e.g. Metformin" },
      { name: "dose", label: "Dose", type: "text", placeholder: "500 mg" },
      { name: "frequency", label: "Frequency", type: "text", placeholder: "BD" },
      { name: "is_current", label: "Current", type: "checkbox", initial: true },
    ],
  },
];

type ListName = (typeof LISTS)[number]["name"];
type Lists = Record<ListName, Row[]>;
type Social = Record<string, string>;

let counter = 0;
const newKey = () => `h${Date.now().toString(36)}${(counter += 1)}`;

function toRows(items: Record<string, unknown>[] | undefined, columns: Column[]): Row[] {
  return (items ?? []).map((item) => {
    const row: Row = { key: newKey(), id: typeof item.id === "number" ? item.id : undefined };
    for (const column of columns) {
      const value = item[column.name];
      row[column.name] = column.type === "checkbox" ? Boolean(value) : value == null ? "" : String(value);
    }
    return row;
  });
}

function toPayload(rows: Row[], columns: Column[]): Record<string, unknown>[] {
  return rows
    .filter((row) => columns.every((column) => !column.required || String(row[column.name] ?? "").trim()))
    .map((row) => {
      const item: Record<string, unknown> = row.id ? { id: row.id } : {};
      for (const column of columns) {
        const value = row[column.name];
        if (column.type === "checkbox") item[column.name] = Boolean(value);
        else if (column.type === "number")
          item[column.name] = String(value ?? "").trim() ? Number(value) : null;
        else item[column.name] = String(value ?? "").trim();
      }
      return item;
    });
}

/** Why a cell can't be saved (Django's messages), or null: years from birth to now, onset 0-120. */
function cellError(column: Column, value: Cell, born?: string | null): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (column.type !== "number" || text === "") return null;
  if (YEAR_FIELDS.has(column.name)) return historyYearError(text, born);
  const number = Number(text);
  if (column.name === "age_at_onset" && (!Number.isInteger(number) || number < 0 || number > 120))
    return "Enter a number from 0 to 120.";
  return null;
}

const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(iso),
  );

export function HistoryStep({ visit }: { visit: VisitDetail }) {
  const history = useVisitHistory(visit.id);
  const patient = usePatient(visit.patient);
  if (history.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-lg" />
        <Skeleton className="h-40 rounded-lg" />
      </div>
    );
  if (history.isError)
    return (
      <StepCard title="History">
        <p className="text-sm text-status-urgent-text">{history.error.detail}</p>
      </StepCard>
    );
  return <HistoryEditor visitId={visit.id} history={history.data} born={patient.data?.date_of_birth} />;
}

function HistoryEditor({
  visitId,
  history,
  born,
}: {
  visitId: number;
  history: VisitHistory;
  born?: string | null;
}) {
  const { schedule, hold, recall } = useAutosave();
  const save = useSaveHistory(visitId);
  // Held back last time this step was open (something couldn't be saved): it comes back as it was.
  const kept = recall<{ lists: Lists; social: Social | null }>("history");
  const [lists, setLists] = useState<Lists>(
    () =>
      kept?.lists ??
      (Object.fromEntries(
        LISTS.map((list) => [
          list.name,
          toRows(history[list.name] as Record<string, unknown>[] | undefined, list.columns),
        ]),
      ) as Lists),
  );
  const [social, setSocial] = useState<Social | null>(() =>
    kept
      ? kept.social
      : history.social_history
        ? Object.fromEntries(
            SOCIAL_FIELDS.map((field) => {
              const value = (history.social_history as Record<string, unknown>)[field.name];
              return [field.name, value == null ? "" : String(value)];
            }),
          )
        : null,
  );
  const [edited, setEdited] = useState(false);

  const commit = (nextLists: Lists, nextSocial: Social | null) => {
    setLists(nextLists);
    setSocial(nextSocial);
    setEdited(true);
    // A year or age Django would refuse isn't sent: it shows under its cell and Complete waits.
    const invalid = LISTS.filter((list) =>
      nextLists[list.name].some((row) =>
        list.columns.some((column) => cellError(column, row[column.name] as Cell, born)),
      ),
    ).map((list) => list.title.toLowerCase());
    if (invalid.length) {
      hold("history", `History: check ${invalid.join(", ")}.`, { lists: nextLists, social: nextSocial });
      return;
    }
    hold("history", null);
    const body: Record<string, unknown> = Object.fromEntries(
      LISTS.map((list) => [list.name, toPayload(nextLists[list.name], list.columns)]),
    );
    if (nextSocial) {
      body.social_history = Object.fromEntries(
        SOCIAL_FIELDS.map((field) => {
          const raw = (nextSocial[field.name] ?? "").trim();
          if (field.type === "number") return [field.name, raw ? Number(raw) : null];
          return [field.name, raw];
        }).filter(([name]) => name !== "cigarettes_per_day" || nextSocial.smoking_status === "CURRENT"),
      );
      if (nextSocial.smoking_status !== "CURRENT")
        (body.social_history as Record<string, unknown>).cigarettes_per_day = null;
    }
    schedule("history", () => save(body as VisitHistoryRequest));
  };

  const updateRow = (name: ListName, key: string, column: string, value: Cell) =>
    commit(
      { ...lists, [name]: lists[name].map((row) => (row.key === key ? { ...row, [column]: value } : row)) },
      social,
    );

  const markUnchanged = () => schedule("history", () => save({ unchanged: true }), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card px-5 py-4 shadow-highlight">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-heading">Pre-filled from the patient&apos;s record.</p>
          <p className="text-xs text-ink-muted">Changes here update the record for future visits.</p>
        </div>
        {history.reviewed_at ? (
          <Badge variant="success">
            <CheckIcon /> Reviewed · {time(history.reviewed_at)}
          </Badge>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={markUnchanged} disabled={edited}>
          <CheckCheckIcon /> No change since last visit
        </Button>
      </div>

      {LISTS.map((list) => (
        <StepCard
          key={list.name}
          title={list.title}
          action={
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                const row: Row = { key: newKey() };
                for (const column of list.columns) row[column.name] = column.initial ?? "";
                setLists({ ...lists, [list.name]: [...lists[list.name], row] });
              }}
            >
              <PlusIcon /> {list.add}
            </Button>
          }
        >
          {lists[list.name].length === 0 ? (
            <p className="text-sm text-ink-muted">None recorded.</p>
          ) : (
            <ul className="space-y-2">
              {lists[list.name].map((row, index) => (
                <li
                  key={row.key}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-line-soft bg-card p-2"
                >
                  {list.columns.map((column) => (
                    <CellInput
                      key={column.name}
                      column={column}
                      label={`${column.label}, row ${index + 1}`}
                      value={row[column.name] as Cell}
                      onChange={(value) => updateRow(list.name, row.key, column.name, value)}
                      error={cellError(column, row[column.name] as Cell, born)}
                      errorId={`history-error-${row.key}-${column.name}`}
                    />
                  ))}
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove row ${index + 1} from ${list.title.toLowerCase()}`}
                    onClick={() =>
                      commit(
                        { ...lists, [list.name]: lists[list.name].filter((item) => item.key !== row.key) },
                        social,
                      )
                    }
                    className="ml-auto"
                  >
                    <Trash2Icon />
                  </Button>
                  {list.columns.map((column) => {
                    const error = cellError(column, row[column.name] as Cell, born);
                    return error ? (
                      <p
                        key={column.name}
                        id={`history-error-${row.key}-${column.name}`}
                        role="alert"
                        className="basis-full text-xs text-status-urgent-text"
                      >
                        {column.label}: {error}
                      </p>
                    ) : null;
                  })}
                </li>
              ))}
            </ul>
          )}
        </StepCard>
      ))}

      <StepCard title="Social history">
        {social === null ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              commit(
                lists,
                Object.fromEntries(SOCIAL_FIELDS.map((field) => [field.name, String(field.initial ?? "")])),
              )
            }
          >
            <PlusIcon /> Record social history
          </Button>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SOCIAL_FIELDS.filter(
              (field) => field.name !== "cigarettes_per_day" || social.smoking_status === "CURRENT",
            ).map((field) => (
              <div key={field.name} className="space-y-1.5">
                <Label htmlFor={`social-${field.name}`} className="text-ink-body">
                  {field.label}
                </Label>
                {field.type === "select" ? (
                  <NativeSelect
                    id={`social-${field.name}`}
                    value={social[field.name] ?? ""}
                    onChange={(event) => commit(lists, { ...social, [field.name]: event.target.value })}
                    className="w-full"
                  >
                    {field.required ? null : <option value="">Not recorded</option>}
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    id={`social-${field.name}`}
                    type={field.type === "number" ? "number" : "text"}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={social[field.name] ?? ""}
                    onChange={(event) => commit(lists, { ...social, [field.name]: event.target.value })}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </StepCard>
    </div>
  );
}

function CellInput({
  column,
  label,
  value,
  onChange,
  error,
  errorId,
}: {
  column: Column;
  label: string;
  value: Cell;
  onChange: (value: Cell) => void;
  error?: string | null;
  errorId?: string;
}) {
  if (column.type === "checkbox")
    return (
      <label className="flex h-10 items-center gap-2 px-1 text-sm text-ink-body">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 accent-primary"
        />
        {column.label}
      </label>
    );
  if (column.type === "select")
    return (
      <NativeSelect
        aria-label={label}
        value={String(value ?? "")}
        onChange={(event) => onChange(event.target.value)}
      >
        {column.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    );
  return (
    <Input
      aria-label={label}
      type={column.type === "number" ? "number" : "text"}
      inputMode={column.type === "number" ? "numeric" : undefined}
      placeholder={column.placeholder}
      value={String(value ?? "")}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={column.type === "number" ? "w-24 font-mono" : column.required ? "min-w-40 flex-1" : "w-36"}
    />
  );
}
