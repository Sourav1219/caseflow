"use client";

/** Find a patient by name, ID or phone (debounced), or follow the link to register a new one. */
import { useQuery } from "@tanstack/react-query";
import { SearchIcon, UserPlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebounced } from "@/hooks/use-debounced";
import { api, type ApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import type { Paginated, PatientRow } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

export function PatientPicker({
  value,
  onChange,
}: {
  value: PatientRow | null;
  onChange: (patient: PatientRow | null) => void;
}) {
  const access = usePatientAccess();
  const [text, setText] = useState("");
  const search = useDebounced(text.trim(), 250);
  const results = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patient-search", search],
    enabled: search.length >= 2,
    queryFn: () => api.get<Paginated<PatientRow>>("/api/patients/", { params: { search, page_size: 6 } }),
  });

  if (value)
    return (
      <div className="flex items-center gap-3 rounded-md border border-line bg-subtle px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink-heading">{value.full_name}</p>
          <p className="font-mono text-xs text-ink-muted">
            {value.patient_id} · {value.phone}
          </p>
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="Choose another patient"
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      </div>
    );

  const rows = search.length >= 2 ? (results.data?.results ?? []) : [];
  return (
    <div className="space-y-2">
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
        />
        <Input
          autoFocus
          aria-label="Search patients"
          placeholder="Name, patient ID or phone"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="pl-9"
        />
      </div>
      {rows.length ? (
        <ul className="divide-y divide-line-soft rounded-md border border-line">
          {rows.map((patient) => (
            <li key={patient.id}>
              <button
                type="button"
                onClick={() => onChange(patient)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm outline-none hover:bg-subtle focus-visible:bg-subtle",
                )}
              >
                <span className="min-w-0 truncate text-ink-heading">{patient.full_name}</span>
                <span className="shrink-0 font-mono text-xs text-ink-muted">{patient.patient_id}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : search.length >= 2 && !results.isFetching ? (
        <p className="text-sm text-ink-muted">No patient found.</p>
      ) : null}
      {access.canRegister ? (
        <Link
          href={access.newPatient}
          className="inline-flex items-center gap-1.5 text-sm text-clay-text underline-offset-4 hover:underline"
        >
          <UserPlusIcon aria-hidden className="size-4" /> Register a new patient
        </Link>
      ) : null}
    </div>
  );
}
