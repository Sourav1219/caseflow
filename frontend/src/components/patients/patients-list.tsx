"use client";

/**
 * Patients table. Searching, filtering, sorting and paging all happen on the server; TanStack Table
 * holds the sort and page state and renders the rows. Used by reception, doctors and (read-only)
 * admins.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  SearchIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounced } from "@/hooks/use-debounced";
import { api, type ApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { BLOOD_GROUPS, formatDate, GENDERS, labelOf } from "@/lib/patients/format";
import type { Paginated, PatientRow } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

import { PatientAvatar } from "./patient-avatar";

const PAGE_SIZE = 20;
const ALL = "all";

/** Column id → the API's ordering field. `flip` for age: oldest first means earliest birth date. */
const ORDERING: Record<string, { field: string; flip?: boolean }> = {
  name: { field: "first_name" },
  patient_id: { field: "patient_id" },
  age: { field: "date_of_birth", flip: true },
  last_visit: { field: "last_visit" },
};

const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });
const column = createColumnHelper<typeof features, PatientRow>();
const NO_ROWS: PatientRow[] = [];

const columns = column.columns([
  column.accessor("full_name", {
    id: "name",
    header: "Name",
    enableSorting: true,
    cell: ({ row }) => (
      <span className="flex items-center gap-3">
        <PatientAvatar name={row.original.full_name} photoUrl={row.original.photo_url} />
        <span className="font-medium text-ink-heading">{row.original.full_name}</span>
      </span>
    ),
  }),
  column.accessor("patient_id", {
    header: "Patient ID",
    cell: ({ getValue }) => <span className="font-mono text-xs">{getValue()}</span>,
  }),
  column.accessor("age", {
    header: "Age / gender",
    cell: ({ row }) => `${row.original.age} · ${labelOf(GENDERS, row.original.gender)}`,
  }),
  column.accessor("phone", {
    header: "Phone",
    enableSorting: false,
    cell: ({ getValue }) => <span className="font-mono text-xs">{getValue()}</span>,
  }),
  column.accessor("last_visit", {
    header: "Last visit",
    cell: ({ getValue }) => formatDate(getValue()) || <span className="text-ink-muted">Not yet</span>,
  }),
  column.accessor("has_allergy", {
    id: "allergy",
    header: "Allergy",
    enableSorting: false,
    cell: ({ getValue }) =>
      getValue() ? (
        <span className="inline-flex items-center" title="Has recorded allergies">
          <span aria-hidden className="size-2.5 rounded-full bg-clay" />
          <span className="sr-only">Has recorded allergies</span>
        </span>
      ) : (
        <span className="sr-only">No known allergies</span>
      ),
  }),
]);

const HIDE_ON_SMALL: Record<string, string> = {
  phone: "hidden lg:table-cell",
  last_visit: "hidden md:table-cell",
  age: "hidden sm:table-cell",
};

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? "" : next)}>
      <SelectTrigger aria-label={label} className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: all</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PatientsList() {
  const access = usePatientAccess();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE });
  const typed = useDebounced({ search: search.trim(), ageMin, ageMax }, 300);

  const firstPage = () => setPagination((value) => ({ ...value, pageIndex: 0 }));
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    firstPage();
  };

  const sort = sorting[0];
  const order = sort ? ORDERING[sort.id] : undefined;
  const descending = sort ? sort.desc !== Boolean(order?.flip) : false;
  const params = {
    search: typed.search,
    gender,
    blood_group: bloodGroup,
    age_min: typed.ageMin,
    age_max: typed.ageMax,
    ordering: order ? `${descending ? "-" : ""}${order.field}` : undefined,
    page: pagination.pageIndex + 1,
    page_size: pagination.pageSize,
  };

  const query = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patients", params],
    queryFn: ({ signal }) => api.get<Paginated<PatientRow>>("/api/patients/", { params, signal }),
    placeholderData: keepPreviousData,
  });

  const total = query.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / pagination.pageSize));
  const table = useTable({
    features,
    columns,
    data: query.data?.results ?? NO_ROWS,
    manualSorting: true,
    manualPagination: true,
    rowCount: total,
    enableMultiSort: false,
    state: { sorting, pagination },
    onSortingChange: (updater) => {
      setSorting(updater);
      firstPage();
    },
    onPaginationChange: setPagination,
  });

  const filtered = Boolean(search || gender || bloodGroup || ageMin || ageMax);
  const clear = () => {
    setSearch("");
    setGender("");
    setBloodGroup("");
    setAgeMin("");
    setAgeMax("");
    firstPage();
  };

  const ageInput = (label: string, value: string, set: (value: string) => void) => (
    <Input
      type="number"
      inputMode="numeric"
      min={0}
      max={130}
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(event) => filter(set)(event.target.value.slice(0, 3))}
      className="w-24"
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <SearchIcon
            aria-hidden
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            aria-label="Search by patient ID, name or phone"
            placeholder="Search ID, name or phone"
            value={search}
            onChange={(event) => filter(setSearch)(event.target.value)}
            className="pl-10"
          />
        </div>
        {access.canRegister ? (
          <Button asChild>
            <Link href={access.newPatient}>
              <UserPlusIcon /> New patient
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <FilterSelect label="Gender" value={gender} onChange={filter(setGender)} options={GENDERS} />
        <FilterSelect
          label="Blood group"
          value={bloodGroup}
          onChange={filter(setBloodGroup)}
          options={BLOOD_GROUPS}
        />
        {ageInput("Min age", ageMin, setAgeMin)}
        {ageInput("Max age", ageMax, setAgeMax)}
        {filtered ? (
          <Button variant="ghost" size="sm" onClick={clear}>
            <XIcon /> Clear
          </Button>
        ) : null}
      </div>

      {query.isError ? (
        <Empty className="rounded-lg border border-line bg-card">
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load patients</EmptyTitle>
            <EmptyDescription>{query.error.detail ?? "Check your connection."}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : !query.isPending && total === 0 ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "No patients match" : "No patients yet"}</EmptyTitle>
            <EmptyDescription>
              {filtered
                ? "Try a different name, ID or phone number, or clear the filters."
                : "Registered patients will appear here."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {filtered ? (
              <Button variant="outline" onClick={clear}>
                Clear search and filters
              </Button>
            ) : access.canRegister ? (
              <Button asChild>
                <Link href={access.newPatient}>Register the first patient</Link>
              </Button>
            ) : null}
          </EmptyContent>
        </Empty>
      ) : (
        <div
          className={cn(
            "overflow-hidden rounded-lg border border-line bg-card shadow-highlight",
            query.isPlaceholderData && "opacity-60 transition-opacity",
          )}
          aria-busy={query.isFetching}
        >
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => {
                    const sortable = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const Icon =
                      sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
                    return (
                      <TableHead
                        key={header.id}
                        className={HIDE_ON_SMALL[header.column.id]}
                        aria-sort={
                          sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined
                        }
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 rounded-sm font-medium hover:text-ink-heading"
                          >
                            <table.FlexRender header={header} />
                            <Icon aria-hidden className={cn("size-3.5", !sorted && "opacity-40")} />
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {query.isPending
                ? Array.from({ length: 8 }, (_, i) => (
                    <TableRow key={i} data-testid="skeleton-row">
                      {columns.map((definition, index) => (
                        <TableCell key={index} className={HIDE_ON_SMALL[definition.id ?? ""]}>
                          <Skeleton className="h-5 w-full max-w-32" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.original.id}
                      className="cursor-pointer"
                      onClick={() => router.push(access.profile(row.original.id))}
                    >
                      {row.getAllCells().map((cell) => (
                        <TableCell key={cell.id} className={HIDE_ON_SMALL[cell.column.id]}>
                          {cell.column.id === "name" ? (
                            // A real link so the row is reachable with the keyboard and opens in a new tab.
                            <Link
                              href={access.profile(row.original.id)}
                              onClick={(event) => event.stopPropagation()}
                              className="inline-block rounded-md no-underline"
                            >
                              <table.FlexRender cell={cell} />
                            </Link>
                          ) : (
                            <table.FlexRender cell={cell} />
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </div>
      )}

      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
          <p role="status">
            {total} {total === 1 ? "patient" : "patients"}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              Previous
            </Button>
            <span>
              Page {pagination.pageIndex + 1} of {pages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
