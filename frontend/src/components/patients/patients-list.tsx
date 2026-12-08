"use client";

/**
 * Patients, find first. A search field that finds as you type (name, patient ID or phone, on the
 * server); results are rows with the matching part highlighted, and the arrow keys plus Enter open
 * one without leaving the field. With nothing typed: the latest registrations as quick links, then
 * the whole register with its filters, sort and pages. Rows show what the role may see: reception
 * and doctors get the last visit and an allergy marker (icon and word); the admin gets the
 * registration date and the Active / Archived switch, never medical data. Used by reception, doctors
 * and admins. Design record: docs/design/README.md ("Patients list", option C).
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import {
  CornerDownLeftIcon,
  SearchIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type KeyboardEvent } from "react";

import { Badge } from "@/components/ui/badge";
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
import { useDebounced } from "@/hooks/use-debounced";
import { api, type ApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { BLOOD_GROUPS, formatDate, GENDERS, labelOf } from "@/lib/patients/format";
import type { Paginated, PatientRow } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

import { PatientAvatar } from "./patient-avatar";

const PAGE_SIZE = 20;
const ALL = "all";

/** Sort choices → the API's ordering. Last visit is for roles that may see visits. */
const SORTS = [
  { value: "-created_at", label: "Newest first" },
  { value: "created_at", label: "Oldest first" },
  { value: "first_name", label: "Name, A to Z" },
  { value: "-first_name", label: "Name, Z to A" },
  { value: "-date_of_birth", label: "Youngest first" },
  { value: "date_of_birth", label: "Oldest patient first" },
  { value: "-last_visit", label: "Seen most recently", medical: true },
] as const;

/** The first match of `term` in `text`, marked. */
function Highlight({ text, term }: { text: string; term: string }) {
  const at = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-accent-soft px-0.5 text-accent-text">
        {text.slice(at, at + term.length)}
      </mark>
      {text.slice(at + term.length)}
    </>
  );
}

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

/** `initialSearch` comes from ?q= (the command menu's "See all patients matching …"). */
export function PatientsList({ initialSearch = "" }: { initialSearch?: string }) {
  const access = usePatientAccess();
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [archived, setArchived] = useState(false); // the admin's switch: active records or the archive
  // A to Z by default: the newest registrations are already the quick links above.
  const [ordering, setOrdering] = useState<string>("first_name");
  const [page, setPage] = useState(1);
  const [cursor, setCursor] = useState(0);
  const typed = useDebounced({ search: search.trim(), ageMin, ageMax }, 300);
  const term = typed.search;

  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
    setCursor(0);
  };

  const params = {
    search: term,
    gender,
    blood_group: bloodGroup,
    archived: archived ? "true" : undefined,
    age_min: typed.ageMin,
    age_max: typed.ageMax,
    ordering,
    page,
    page_size: PAGE_SIZE,
  };
  const query = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patients", params],
    queryFn: ({ signal }) => api.get<Paginated<PatientRow>>("/api/patients/", { params, signal }),
    placeholderData: keepPreviousData,
  });
  // The latest registrations, shown as quick links while nothing is typed.
  const latest = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patients", "latest"],
    queryFn: ({ signal }) =>
      api.get<Paginated<PatientRow>>("/api/patients/", {
        params: { ordering: "-created_at", page_size: 6 },
        signal,
      }),
  });

  const rows = query.data?.results ?? [];
  const total = query.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const searching = Boolean(term);
  const filtered = Boolean(gender || bloodGroup || ageMin || ageMax);
  const clear = () => {
    setSearch("");
    setGender("");
    setBloodGroup("");
    setAgeMin("");
    setAgeMax("");
    setPage(1);
    setCursor(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!rows.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((current) => Math.min(current + 1, rows.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && searching && rows[cursor]) {
      event.preventDefault();
      router.push(access.profile(rows[cursor].id));
    } else if (event.key === "Escape" && search) {
      setSearch("");
      setCursor(0);
    }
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Find a patient by name, patient ID or phone</span>
          <SearchIcon
            aria-hidden
            className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="text"
            role="searchbox"
            value={search}
            onChange={(event) => filter(setSearch)(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Find a patient: name, ID or phone"
            aria-controls="patients-results"
            autoComplete="off"
            className="h-11 w-full rounded-pill border border-line-strong bg-subtle pr-11 pl-11 text-base text-ink-heading outline-none placeholder:text-ink-muted focus-visible:shadow-[var(--focus-ring)]"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear the search"
              onClick={() => filter(setSearch)("")}
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-pill text-ink-muted transition-colors hover:bg-line-soft hover:text-ink-heading"
            >
              <XIcon aria-hidden className="size-4" />
            </button>
          ) : null}
        </label>
        {access.canRegister ? (
          <Button asChild>
            <Link href={access.newPatient}>
              <UserPlusIcon /> New patient
            </Link>
          </Button>
        ) : null}
      </div>

      {!searching && !filtered && !archived && page === 1 && latest.data?.results.length ? (
        <section aria-label="Registered most recently">
          <h2 className="font-sans text-sm text-ink-muted">Registered most recently</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 max-sm:[&>li:nth-child(n+4)]:hidden">
            {latest.data.results.map((patient) => (
              <li key={patient.id}>
                <Link
                  href={access.profile(patient.id)}
                  className="flex items-center gap-3 rounded-md border border-line bg-card px-3 py-2.5 no-underline transition-colors hover:bg-subtle"
                >
                  <PatientAvatar name={patient.full_name} photoUrl={patient.photo_url} className="size-9" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink-heading">
                      {patient.full_name}
                    </span>
                    <span className="block text-xs text-ink-muted">
                      registered{" "}
                      {formatDistanceToNowStrict(new Date(patient.created_at), { addSuffix: true })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label={searching ? "Search results" : "All patients"} className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
          {access.canManageRecords ? (
            <div
              role="group"
              aria-label="Records"
              className="inline-flex rounded-pill border border-line bg-card p-1"
            >
              {[
                { value: false, label: "Active" },
                { value: true, label: "Archived" },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={archived === option.value}
                  onClick={() => {
                    setArchived(option.value);
                    setPage(1);
                  }}
                  className={cn(
                    "h-8 rounded-pill px-4 text-xs font-medium transition-colors",
                    archived === option.value
                      ? "bg-subtle text-ink-heading shadow-highlight"
                      : "text-ink-muted hover:text-ink-heading",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
          <FilterSelect label="Gender" value={gender} onChange={filter(setGender)} options={GENDERS} />
          {access.canSeeMedical ? (
            <FilterSelect
              label="Blood group"
              value={bloodGroup}
              onChange={filter(setBloodGroup)}
              options={BLOOD_GROUPS}
            />
          ) : null}
          {ageInput("Min age", ageMin, setAgeMin)}
          {ageInput("Max age", ageMax, setAgeMax)}
          <Select value={ordering} onValueChange={filter(setOrdering)}>
            <SelectTrigger aria-label="Sort" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.filter((sort) => !("medical" in sort) || access.canSeeMedical).map((sort) => (
                <SelectItem key={sort.value} value={sort.value}>
                  {sort.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {searching || filtered ? (
            <Button variant="ghost" size="sm" onClick={clear}>
              <XIcon /> Clear
            </Button>
          ) : null}
          <p role="status" className="ml-auto text-sm text-ink-muted">
            {query.data
              ? searching
                ? `${total} found${total ? ". Arrow keys to choose, Enter to open." : ""}`
                : `${total} ${total === 1 ? "patient" : "patients"}${archived ? " archived" : ""}`
              : ""}
          </p>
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
              <EmptyTitle>
                {searching || filtered
                  ? "Nobody matches"
                  : archived
                    ? "No archived patients"
                    : access.role === "DOCTOR"
                      ? "No patients of yours yet"
                      : "No patients yet"}
              </EmptyTitle>
              <EmptyDescription>
                {searching || filtered
                  ? "Try part of the name, the patient ID or the phone number, or clear the filters."
                  : archived
                    ? "Patients you archive appear here, ready to be restored."
                    : access.role === "DOCTOR"
                      ? "Patients appear here once they're booked with you, you see them, or you register them."
                      : "Registered patients will appear here."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {searching || filtered ? (
                <Button variant="outline" onClick={clear}>
                  Clear search and filters
                </Button>
              ) : access.canRegister && !archived ? (
                <Button asChild>
                  <Link href={access.newPatient}>Register the first patient</Link>
                </Button>
              ) : null}
            </EmptyContent>
          </Empty>
        ) : (
          <ul
            id="patients-results"
            className={cn(
              "divide-y divide-line-soft rounded-lg border border-line bg-card px-2 shadow-highlight",
              query.isPlaceholderData && "opacity-60 transition-opacity",
            )}
            aria-busy={query.isFetching}
          >
            {query.isPending
              ? Array.from({ length: 8 }, (_, i) => (
                  <li key={i} data-testid="skeleton-row" className="flex items-center gap-4 px-2 py-3">
                    <Skeleton className="size-10 rounded-pill" />
                    <Skeleton className="h-5 w-56" />
                  </li>
                ))
              : rows.map((patient, i) => {
                  const active = searching && i === cursor;
                  return (
                    <li key={patient.id}>
                      <Link
                        href={access.profile(patient.id)}
                        onPointerEnter={() => searching && setCursor(i)}
                        className={cn(
                          "my-1 flex items-center gap-4 rounded-md px-2 py-2.5 no-underline transition-colors hover:bg-subtle",
                          active && "bg-subtle",
                        )}
                      >
                        <PatientAvatar
                          name={patient.full_name}
                          photoUrl={patient.photo_url}
                          className="size-10"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display text-lg leading-tight text-ink-heading">
                            <Highlight text={patient.full_name} term={term} />
                          </span>
                          <span className="block truncate text-xs text-ink-body">
                            <span className="font-mono">
                              <Highlight text={patient.patient_id} term={term} />
                            </span>
                            , {patient.age}, {labelOf(GENDERS, patient.gender).toLowerCase()},{" "}
                            <span className="font-mono">
                              <Highlight text={patient.phone} term={term} />
                            </span>
                          </span>
                        </span>
                        {access.canSeeMedical && patient.has_allergy ? (
                          <Badge variant="alert" className="shrink-0">
                            <TriangleAlertIcon aria-hidden /> Allergy
                          </Badge>
                        ) : null}
                        <span className="shrink-0 text-right text-xs whitespace-nowrap text-ink-muted max-sm:hidden">
                          {patient.archived_at
                            ? `Archived ${formatDate(patient.archived_at)}`
                            : access.canSeeMedical
                              ? patient.last_visit
                                ? `Last seen ${formatDate(patient.last_visit)}`
                                : "Not seen yet"
                              : `Registered ${formatDate(patient.created_at)}`}
                        </span>
                        {active ? (
                          <CornerDownLeftIcon
                            aria-hidden
                            className="size-4 shrink-0 text-ink-muted max-sm:hidden"
                          />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
          </ul>
        )}

        {total > PAGE_SIZE ? (
          <nav
            aria-label="Pages"
            className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted"
          >
            <span>
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </span>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
