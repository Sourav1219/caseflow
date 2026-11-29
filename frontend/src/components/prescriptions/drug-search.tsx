"use client";

/** The medicine box: type to search the clinic's drug catalogue (debounced), or just keep what you
 * typed for something that isn't in it. Base UI Autocomplete, styled like our inputs and menus. */
import { Autocomplete } from "@base-ui/react/autocomplete";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { useDebounced } from "@/hooks/use-debounced";
import { api, type ApiError } from "@/lib/api";
import type { Paginated } from "@/lib/patients/types";
import type { Drug } from "@/lib/prescriptions/rx";

const titleCase = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

export function DrugSearch({
  value,
  label,
  onType,
  onPick,
}: {
  value: string;
  label: string;
  /** Free text: no longer tied to a catalogue drug. */
  onType: (text: string) => void;
  onPick: (drug: Drug) => void;
}) {
  const [open, setOpen] = useState(false);
  const search = useDebounced(value.trim(), 250);
  const results = useQuery<Paginated<Drug>, ApiError>({
    queryKey: ["drugs", search.toLowerCase()],
    enabled: open && search.length >= 2,
    queryFn: () => api.get<Paginated<Drug>>("/api/drugs/", { params: { search, page_size: 8 } }),
    staleTime: 5 * 60_000,
  });
  const drugs = search.length >= 2 ? (results.data?.results ?? []) : [];

  return (
    <Autocomplete.Root
      items={drugs}
      filter={null}
      value={value}
      open={open && search.length >= 2}
      onOpenChange={setOpen}
      itemToStringValue={(drug: Drug) => drug.label}
      onValueChange={(next, details) => {
        // Picking an item is handled by the item itself, which knows which drug it was.
        if (details.reason !== "item-press") {
          onType(next);
          setOpen(true);
        }
      }}
    >
      <Autocomplete.Input
        aria-label={label}
        placeholder="Search or type a medicine"
        className="h-10 w-full min-w-0 rounded-sm border border-line-strong bg-subtle px-3 text-sm font-medium text-ink-heading outline-none placeholder:font-normal placeholder:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={6} className="z-50 outline-none">
          <Autocomplete.Popup className="max-h-72 w-[var(--anchor-width)] min-w-64 overflow-y-auto rounded-md border border-line bg-card p-1 shadow-card">
            {!drugs.length ? (
              <p className="px-3 py-2 text-xs text-ink-muted">
                {results.isFetching
                  ? "Searching…"
                  : `Not in the catalogue: "${value.trim()}" is kept as typed.`}
              </p>
            ) : null}
            <Autocomplete.List>
              {(drug: Drug) => (
                <Autocomplete.Item
                  key={drug.id}
                  value={drug}
                  onClick={() => {
                    onPick(drug);
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-sm outline-none data-highlighted:bg-subtle"
                >
                  <span className="text-ink-heading">
                    {drug.name} <span className="font-mono text-xs text-ink-muted">{drug.strength}</span>
                  </span>
                  <Badge variant="secondary">{titleCase(drug.form ?? "OTHER")}</Badge>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
