"use client";

/**
 * CommandMenu: the top bar's search. The search pill morphs into a centred panel (click, Ctrl K /
 * ⌘K, or "/" when not typing). For staff it searches GET /api/search/ (debounced): patients by name,
 * patient ID or phone, visits by diagnosis (doctors only) and today's/upcoming appointments. It also
 * lists the role's pages and actions: New patient, Go to queue, Start case for the highlighted patient
 * (doctors; Ctrl/⌘ + Enter), switch theme, change password, log out.
 * With nothing typed it shows the patients seen most recently. ↑↓ move, Enter opens, Esc closes.
 *
 * Technique from Watermelon UI "command-search" (the trigger morphs into the palette through a shared
 * layoutId, sectioned results, keyboard hints; https://ui.watermelon.sh). Rebuilt on cmdk (combobox
 * semantics, keyboard navigation) inside a Radix dialog (focus trap, Esc, screen-reader title), with
 * theme tokens, no blur, a ~250 ms morph (in-app motion rule), and no morph for reduced motion
 * (MotionConfig reducedMotion="user" skips layout animations).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  ClipboardListIcon,
  CornerDownLeftIcon,
  KeyRoundIcon,
  ListOrderedIcon,
  LogOutIcon,
  MoonIcon,
  SearchIcon,
  StethoscopeIcon,
  SunIcon,
  UserPlusIcon,
  UserRoundIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, type Transition } from "motion/react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { switchTheme } from "@/components/app/theme-toggle";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { NAV } from "@/config/nav";
import { useDebounced } from "@/hooks/use-debounced";
import { useMounted } from "@/hooks/use-mounted";
import { visitKey } from "@/components/visits/use-visit";
import { api, type ApiError } from "@/lib/api";
import { dayLabel, hhmm, STATUS_LABEL } from "@/lib/appointments/booking";
import { ROLE_HOME, type Role } from "@/lib/auth/roles";
import { usePatientAccess } from "@/lib/patients/access";
import { clinicToday, formatDate, GENDERS, labelOf } from "@/lib/patients/format";
import type { Paginated, PatientRow } from "@/lib/patients/types";
import type { VisitDetail } from "@/lib/visits/types";
import type { components } from "@/types/api";

type SearchResult = components["schemas"]["SearchResult"];
import { cn } from "@/lib/utils";

const MORPH: Transition = { type: "spring", bounce: 0.12, duration: 0.28 };
const RESULTS = 6;
const RECENT = 5;

interface Entry {
  id: string;
  label: string;
  /** Extra words that should find this entry. */
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

/** Pages outside the sidebar that are still worth jumping to. */
const EXTRA_PAGES: Record<Role, { href: string; label: string; icon: LucideIcon; about: string }[]> = {
  DOCTOR: [
    { href: "/doctor/new-patient", label: "New patient", icon: UserPlusIcon, about: "register add" },
    { href: "/profile", label: "My profile", icon: UserRoundIcon, about: "account details" },
  ],
  RECEPTIONIST: [{ href: "/profile", label: "My profile", icon: UserRoundIcon, about: "account details" }],
  ADMIN: [
    { href: "/admin/new-patient", label: "New patient", icon: UserPlusIcon, about: "register add" },
    { href: "/profile", label: "My profile", icon: UserRoundIcon, about: "account details" },
  ],
  PATIENT: [
    { href: "/portal/book", label: "Book appointment", icon: CalendarPlusIcon, about: "slot doctor visit" },
  ],
};

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (entry: Entry, query: string[]) => {
  const haystack = `${entry.label} ${entry.keywords}`.toLowerCase();
  return query.every((word) => haystack.includes(word));
};
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Marks the typed words inside `text`. */
function Highlight({ text, query }: { text: string; query: string[] }) {
  if (!query.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${query.map(escapeRegExp).join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 ? (
          <mark key={index} className="rounded-[3px] bg-accent-soft text-accent-text">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

const ITEM =
  "group flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm text-ink-body outline-none select-none data-[selected=true]:bg-subtle data-[selected=true]:text-ink-heading";
const GROUP =
  "px-1.5 pb-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-3 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:tracking-wider **:[[cmdk-group-heading]]:text-ink-muted **:[[cmdk-group-heading]]:uppercase";

/** The ↵ that shows on the highlighted row. */
function EnterHint() {
  return (
    <CornerDownLeftIcon
      aria-hidden
      className="ml-auto size-3.5 shrink-0 text-ink-muted opacity-0 group-data-[selected=true]:opacity-100"
    />
  );
}

function EntryItem({ entry, query }: { entry: Entry; query: string[] }) {
  const Icon = entry.icon;
  return (
    <Command.Item value={entry.id} onSelect={entry.run} className={ITEM}>
      <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-line bg-card text-ink-muted group-data-[selected=true]:text-ink-heading">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="truncate">
        <Highlight text={entry.label} query={query} />
      </span>
      <EnterHint />
    </Command.Item>
  );
}

function PatientItem({
  patient,
  query,
  recent,
  onSelect,
}: {
  patient: PatientRow;
  query: string[];
  recent?: boolean;
  onSelect: () => void;
}) {
  return (
    <Command.Item value={`patient-${patient.id}`} onSelect={onSelect} className={ITEM}>
      <PatientAvatar name={patient.full_name} photoUrl={patient.photo_url} className="size-8" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-ink-heading">
            <Highlight text={patient.full_name} query={query} />
          </span>
          {patient.has_allergy ? (
            <span className="shrink-0 rounded-pill bg-alert px-1.5 py-px text-[10px] font-medium text-alert-foreground">
              Allergy
            </span>
          ) : null}
        </span>
        <span className="block truncate text-xs text-ink-muted">
          <span className="font-mono">
            <Highlight text={patient.patient_id} query={query} />
          </span>
          {" · "}
          {patient.age} y · {labelOf(GENDERS, patient.gender)}
          {recent && patient.last_visit ? (
            <> · Seen {formatDate(patient.last_visit)}</>
          ) : recent ? (
            <> · Registered {formatDate(patient.created_at)}</>
          ) : (
            <>
              {" · "}
              <span className="font-mono">
                <Highlight text={patient.phone} query={query} />
              </span>
            </>
          )}
        </span>
      </span>
      <EnterHint />
    </Command.Item>
  );
}

function PatientSkeletons() {
  return (
    <div aria-hidden className="space-y-1 px-1.5 py-1">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-2.5 py-2">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Hint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
      {children}
    </span>
  );
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function CommandMenu() {
  const { role, logout } = useAuth();
  const access = usePatientAccess();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const staff = role !== "PATIENT";
  const typed = query.trim();
  const term = useDebounced(typed, 200);
  const queryWords = useMemo(() => words(typed), [typed]);
  const mac = mounted && /Mac|iPhone|iPad/.test(navigator.userAgent);

  const changeOpen = (value: boolean) => {
    setOpen(value);
    if (!value) setQuery("");
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setOpen((value) => !value);
        setQuery("");
      } else if (
        key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isTyping(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // One request for every group: patients, visits (doctors only) and today's/upcoming appointments.
  const search = useQuery<SearchResult, ApiError>({
    queryKey: ["search", term],
    queryFn: ({ signal }) => api.get("/api/search/", { params: { q: term }, signal }),
    enabled: open && staff && term.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const queryClient = useQueryClient();
  const startCase = useMutation<VisitDetail, ApiError, PatientRow>({
    mutationFn: (patient) => api.post<VisitDetail>(`/api/patients/${patient.id}/visits/start/`),
    onSuccess: (visit) => {
      queryClient.setQueryData(visitKey(visit.id), visit);
      void queryClient.invalidateQueries({ queryKey: ["visit-drafts"] });
      go(`/doctor/visits/${visit.id}`);
    },
    onError: (error) => toast.error(error.detail),
  });
  const recent = useQuery<Paginated<PatientRow>, ApiError>({
    queryKey: ["patients", "command", "recent"],
    queryFn: ({ signal }) =>
      api.get("/api/patients/", {
        // The admin doesn't see visit dates, so gets the newest registrations instead.
        params: { ordering: access.canSeeMedical ? "-last_visit" : "-created_at", page_size: RECENT },
        signal,
      }),
    enabled: open && staff,
    staleTime: 60_000,
  });

  const go = (href: string) => {
    changeOpen(false);
    router.push(href);
  };

  const pages: Entry[] = [...NAV[role], ...EXTRA_PAGES[role]].map((item) => ({
    id: `page-${item.href}`,
    label: item.label,
    keywords: `${item.about} page`,
    icon: item.icon,
    run: () => go(item.href),
  }));

  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
  const home = ROLE_HOME[role];
  const actions: Entry[] = [
    ...(access.canRegister
      ? [
          {
            id: "action-new-patient",
            label: "New patient",
            keywords: "register add",
            icon: UserPlusIcon,
            run: () => go(access.newPatient),
          },
        ]
      : []),
    ...(role === "DOCTOR" || role === "RECEPTIONIST"
      ? [
          {
            id: "action-queue",
            label: "Go to queue",
            keywords: "waiting today tokens",
            icon: ListOrderedIcon,
            run: () => go(`${home}/queue`),
          },
        ]
      : []),
    {
      id: "action-theme",
      label: nextTheme === "dark" ? "Switch to dark theme" : "Switch to light theme",
      keywords: "theme mode dark light appearance colour color",
      icon: nextTheme === "dark" ? MoonIcon : SunIcon,
      run: () => {
        changeOpen(false);
        // After the panel has folded back, so the reveal starts from the theme button on a quiet page.
        window.setTimeout(() => {
          const box = document.querySelector("[data-theme-toggle]")?.getBoundingClientRect();
          switchTheme(nextTheme, setTheme, {
            x: box ? box.left + box.width / 2 : window.innerWidth / 2,
            y: box ? box.top + box.height / 2 : 0,
          });
        }, 320);
      },
    },
    {
      id: "action-password",
      label: "Change password",
      keywords: "security account",
      icon: KeyRoundIcon,
      run: () => go("/change-password"),
    },
    {
      id: "action-logout",
      label: "Log out",
      keywords: "sign out exit",
      icon: LogOutIcon,
      run: () => {
        changeOpen(false);
        void logout();
      },
    },
  ];

  const shownPages = queryWords.length ? pages.filter((entry) => matches(entry, queryWords)) : pages;
  const shownActions = queryWords.length ? actions.filter((entry) => matches(entry, queryWords)) : actions;
  const searchingPatients = staff && typed.length >= 2;
  const patientRows = searchingPatients ? (search.data?.patients ?? []) : [];
  const visitRows = searchingPatients ? (search.data?.visits ?? []) : [];
  const appointmentRows = searchingPatients ? (search.data?.appointments ?? []) : [];
  const recentRows = (recent.data?.results ?? []).filter(
    (patient) => patient.last_visit || !access.canSeeMedical,
  );
  const waiting = searchingPatients && (term !== typed || search.isFetching);
  const nothing =
    !waiting &&
    !patientRows.length &&
    !visitRows.length &&
    !appointmentRows.length &&
    !shownPages.length &&
    !shownActions.length;

  // Highlight the top row whenever the query or what's on top changes (e.g. patients arriving after
  // the pages); otherwise keep the row the user moved to.
  const firstValue =
    (!typed && staff && recentRows[0] ? `patient-${recentRows[0].id}` : undefined) ??
    (patientRows[0] ? `patient-${patientRows[0].id}` : undefined) ??
    shownPages[0]?.id ??
    shownActions[0]?.id ??
    "";
  const pickKey = `${typed}|${firstValue}`;
  const [pick, setPick] = useState({ key: "", value: "" });
  const selected = pick.key === pickKey ? pick.value : firstValue;

  // Doctors: "Start case" acts on the patient last highlighted (or the top one), so it still knows who
  // after the highlight moves down to the action itself. Ctrl/⌘ + Enter does it from the patient row.
  const listedPatients = typed ? patientRows : recentRows;
  const [lastPatientId, setLastPatientId] = useState<number | null>(null);
  const caseTarget =
    role === "DOCTOR"
      ? (listedPatients.find((patient) => patient.id === lastPatientId) ?? listedPatients[0])
      : undefined;
  const caseAction: Entry | null = caseTarget
    ? {
        id: "action-start-case",
        label: `Start case for ${caseTarget.full_name}`,
        keywords: "visit consultation case wizard",
        icon: StethoscopeIcon,
        run: () => startCase.mutate(caseTarget),
      }
    : null;
  const choose = (value: string) => {
    setPick({ key: pickKey, value });
    if (value.startsWith("patient-")) setLastPatientId(Number(value.slice("patient-".length)));
  };

  return (
    <>
      <div className="relative size-10 shrink-0 sm:w-28 lg:w-60">
        {open ? null : (
          <motion.button
            ref={triggerRef}
            type="button"
            layoutId="command-menu"
            transition={MORPH}
            onClick={() => changeOpen(true)}
            // Holds every word shown (label and shortcut), so voice control can use either (audit Q01).
            aria-label={`${staff ? "Search patients" : "Search"} (${mac ? "⌘ K" : "Ctrl K"})`}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K /"
            style={{ borderRadius: 20 }}
            className="absolute inset-0 flex items-center gap-2 border border-transparent px-3 text-sm text-ink-muted transition-colors hover:bg-subtle hover:text-ink-heading max-sm:justify-center sm:border-line-strong sm:bg-card"
          >
            <motion.span layoutId="command-menu-icon" transition={MORPH} className="flex">
              <SearchIcon aria-hidden className="size-4" />
            </motion.span>
            <span className="hidden flex-1 truncate text-left lg:inline">
              {staff ? "Search patients…" : "Search…"}
            </span>
            <Kbd aria-hidden className="ml-auto hidden sm:inline-flex">
              {mac ? "⌘ K" : "Ctrl K"}
            </Kbd>
          </motion.button>
        )}
      </div>

      <DialogPrimitive.Root open={open} onOpenChange={changeOpen}>
        <AnimatePresence>
          {open ? (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Overlay forceMount asChild>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="fixed inset-0 z-50 bg-inverse/40"
                />
              </DialogPrimitive.Overlay>
              <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3 sm:top-[12vh] sm:px-4">
                <DialogPrimitive.Content
                  forceMount
                  asChild
                  onCloseAutoFocus={(event) => {
                    // The pill was unmounted while open; focus it again once it is back.
                    event.preventDefault();
                    requestAnimationFrame(() => triggerRef.current?.focus());
                  }}
                >
                  <motion.div
                    layoutId="command-menu"
                    transition={MORPH}
                    style={{ borderRadius: 20 }}
                    className="pointer-events-auto w-full max-w-[40rem] overflow-hidden border border-line bg-card text-popover-foreground shadow-card outline-none"
                  >
                    <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
                    <DialogPrimitive.Description className="sr-only">
                      {staff ? "Find patients, pages and actions." : "Find pages and actions."}
                    </DialogPrimitive.Description>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { delay: 0.08, duration: 0.15 } }}
                      exit={{ opacity: 0, transition: { duration: 0.08 } }}
                    >
                      <Command
                        shouldFilter={false}
                        loop
                        label="Search CaseFlow"
                        value={selected}
                        onValueChange={choose}
                        onKeyDown={(event) => {
                          if (
                            caseAction &&
                            event.key === "Enter" &&
                            (event.ctrlKey || event.metaKey) &&
                            selected.startsWith("patient-")
                          ) {
                            event.preventDefault();
                            caseAction.run();
                          }
                        }}
                      >
                        <div className="flex items-center gap-3 border-b border-line-soft px-4">
                          <motion.span
                            layoutId="command-menu-icon"
                            transition={MORPH}
                            className="flex text-ink-muted"
                          >
                            <SearchIcon aria-hidden className="size-[18px]" />
                          </motion.span>
                          <Command.Input
                            value={query}
                            onValueChange={setQuery}
                            placeholder={
                              staff ? "Search name, patient ID or phone…" : "Search pages and actions…"
                            }
                            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink-heading outline-none placeholder:text-ink-muted focus-visible:shadow-none"
                          />
                          {waiting ? <Spinner className="size-4 text-ink-muted" /> : null}
                          <DialogPrimitive.Close
                            aria-label="Close search"
                            className="grid place-items-center rounded-sm text-ink-muted hover:text-ink-heading"
                          >
                            <Kbd className="hidden sm:inline-flex">Esc</Kbd>
                            <XIcon aria-hidden className="size-5 sm:hidden" />
                          </DialogPrimitive.Close>
                        </div>

                        <Command.List className="max-h-[min(26rem,62vh)] scroll-py-2 overflow-y-auto overscroll-contain pb-1.5">
                          {staff && !typed && recentRows.length ? (
                            <Command.Group
                              heading={access.canSeeMedical ? "Recently seen" : "Recently registered"}
                              className={GROUP}
                            >
                              {recentRows.map((patient) => (
                                <PatientItem
                                  key={patient.id}
                                  patient={patient}
                                  query={[]}
                                  recent
                                  onSelect={() => go(access.profile(patient.id))}
                                />
                              ))}
                            </Command.Group>
                          ) : null}

                          {searchingPatients ? (
                            waiting && !patientRows.length ? (
                              <Command.Loading label="Searching patients">
                                <PatientSkeletons />
                              </Command.Loading>
                            ) : patientRows.length ? (
                              <Command.Group heading="Patients" className={GROUP}>
                                {patientRows.map((patient) => (
                                  <PatientItem
                                    key={patient.id}
                                    patient={patient}
                                    query={queryWords}
                                    onSelect={() => go(access.profile(patient.id))}
                                  />
                                ))}
                                {patientRows.length >= RESULTS ? (
                                  <Command.Item
                                    value="patients-all"
                                    onSelect={() => go(`${access.list}?q=${encodeURIComponent(typed)}`)}
                                    className={cn(ITEM, "text-ink-muted")}
                                  >
                                    <span className="grid size-8 shrink-0 place-items-center">
                                      <ArrowRightIcon aria-hidden className="size-4" />
                                    </span>
                                    See all patients matching “{typed}”
                                    <EnterHint />
                                  </Command.Item>
                                ) : null}
                              </Command.Group>
                            ) : search.isError ? (
                              <p className="px-4 pt-4 text-sm text-ink-muted">
                                Patient search failed. Try again.
                              </p>
                            ) : null
                          ) : null}

                          {visitRows.length ? (
                            <Command.Group heading="Visits" className={GROUP}>
                              {visitRows.map((visit) => (
                                <Command.Item
                                  key={visit.id}
                                  value={`visit-${visit.id}`}
                                  onSelect={() => go(access.visit(visit.id))}
                                  className={ITEM}
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-line bg-card text-ink-muted group-data-[selected=true]:text-ink-heading">
                                    <ClipboardListIcon aria-hidden className="size-4" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium text-ink-heading">
                                      <Highlight text={visit.diagnoses.join(", ")} query={queryWords} />
                                    </span>
                                    <span className="block truncate text-xs text-ink-muted">
                                      {visit.patient_name} ·{" "}
                                      <span className="font-mono">{visit.patient_code}</span> ·{" "}
                                      {formatDate(visit.completed_at)} · {visit.doctor_name}
                                    </span>
                                  </span>
                                  <EnterHint />
                                </Command.Item>
                              ))}
                            </Command.Group>
                          ) : null}

                          {appointmentRows.length ? (
                            <Command.Group heading="Appointments" className={GROUP}>
                              {appointmentRows.map((appointment) => (
                                <Command.Item
                                  key={appointment.id}
                                  value={`appointment-${appointment.id}`}
                                  onSelect={() => go(access.profile(appointment.patient))}
                                  className={ITEM}
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-line bg-card text-ink-muted group-data-[selected=true]:text-ink-heading">
                                    <CalendarDaysIcon aria-hidden className="size-4" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium text-ink-heading">
                                      <Highlight text={appointment.patient_name} query={queryWords} />
                                    </span>
                                    <span className="block truncate text-xs text-ink-muted">
                                      {appointment.date === clinicToday()
                                        ? "Today"
                                        : dayLabel(appointment.date)}{" "}
                                      at {hhmm(appointment.start_time)} · {appointment.doctor_name} ·{" "}
                                      {appointment.status ? STATUS_LABEL[appointment.status] : ""}
                                    </span>
                                  </span>
                                  <EnterHint />
                                </Command.Item>
                              ))}
                            </Command.Group>
                          ) : null}

                          {shownPages.length ? (
                            <Command.Group heading={typed ? "Pages" : "Go to"} className={GROUP}>
                              {shownPages.map((entry) => (
                                <EntryItem key={entry.id} entry={entry} query={queryWords} />
                              ))}
                            </Command.Group>
                          ) : null}

                          {shownActions.length || caseAction ? (
                            <Command.Group heading="Actions" className={GROUP}>
                              {caseAction ? (
                                <Command.Item
                                  value={caseAction.id}
                                  onSelect={caseAction.run}
                                  disabled={startCase.isPending}
                                  className={ITEM}
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-line bg-card text-ink-muted group-data-[selected=true]:text-ink-heading">
                                    {startCase.isPending ? (
                                      <Spinner className="size-4" />
                                    ) : (
                                      <StethoscopeIcon aria-hidden className="size-4" />
                                    )}
                                  </span>
                                  <span className="truncate">{caseAction.label}</span>
                                  <Kbd aria-hidden className="ml-auto hidden sm:inline-flex">
                                    {mac ? "⌘ ↵" : "Ctrl ↵"}
                                  </Kbd>
                                </Command.Item>
                              ) : null}
                              {shownActions.map((entry) => (
                                <EntryItem key={entry.id} entry={entry} query={queryWords} />
                              ))}
                            </Command.Group>
                          ) : null}

                          {nothing ? (
                            <div className="px-6 py-10 text-center">
                              <p className="text-sm font-medium text-ink-heading">
                                Nothing matches “{typed}”
                              </p>
                              <p className="mt-1 text-sm text-ink-muted">
                                {staff
                                  ? "Try a first or last name, a patient ID like PCT-2026-0042, or a phone number."
                                  : "Try a page name such as visits or prescriptions."}
                              </p>
                            </div>
                          ) : null}
                        </Command.List>

                        <div className="hidden items-center gap-4 border-t border-line-soft px-4 py-2.5 text-xs text-ink-muted sm:flex">
                          <Hint keys={["↑", "↓"]}>to move</Hint>
                          <Hint keys={["↵"]}>to open</Hint>
                          <Hint keys={["Esc"]}>to close</Hint>
                          {caseAction ? <Hint keys={[mac ? "⌘ ↵" : "Ctrl ↵"]}>to start a case</Hint> : null}
                          {staff && typed.length === 1 ? (
                            <span className="ml-auto">Type one more letter to search patients</span>
                          ) : null}
                        </div>
                      </Command>
                    </motion.div>
                  </motion.div>
                </DialogPrimitive.Content>
              </div>
            </DialogPrimitive.Portal>
          ) : null}
        </AnimatePresence>
      </DialogPrimitive.Root>
    </>
  );
}
