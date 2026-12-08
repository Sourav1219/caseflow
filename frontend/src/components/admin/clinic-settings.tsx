"use client";

/**
 * Admin: the clinic's settings as a card and a clock. ClinicCard holds the name, tagline, address,
 * phone, email and logo (click any line to edit it in place); ClinicClock holds the opening hours
 * (drag the Open and Close handles) with a ring showing when no doctor is in; beside them the opening
 * days and the appointment length as one-click buttons, and the doctor-gap sentence. Nothing is sent
 * until Save: a save bar slides up once something has changed (Discard or Save). Checked before
 * saving: a name, a valid email, at least one opening day, closing after opening; Django's own
 * errors land on the matching line. Hours and slot length shape booking (free slots are cut from the
 * doctors' schedules in steps of the slot length); the logo, name and contacts print on every
 * prescription (preview behind "See the prescription letterhead").
 * Design record: docs/design/README.md ("Clinic settings", option G).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangleIcon, FileTextIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { PageSkeleton } from "@/components/shell/shell-skeleton";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMounted } from "@/hooks/use-mounted";
import { api, isApiError, type ApiError } from "@/lib/api";
import type { ClinicSettings, Paginated } from "@/lib/patients/types";
import { DAY_NAMES, coverageSentence, toMinutes } from "@/lib/staff/rota";
import type { Staff } from "@/lib/staff/types";
import { cn } from "@/lib/utils";
import { ADDRESS_MAX, CLINIC_PHONE_MESSAGE, isClinicPhone } from "@/lib/validation";

import { ClinicCard, type ClinicDetails } from "./clinic-card";
import { ClinicClock } from "./clinic-clock";

const MAX_LOGO = 2 * 1024 * 1024;
const MAX_LOGO_SIDE = 2000;
const SLOTS = [5, 10, 15, 20, 30, 45, 60];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Draft extends ClinicDetails {
  days: number[];
  open: number;
  close: number;
  slot: number;
}

type ErrorKey = keyof ClinicDetails | "days" | "hours" | "slot";

const toDraft = (settings: ClinicSettings): Draft => ({
  name: settings.name ?? "",
  tagline: settings.tagline ?? "",
  address: settings.address ?? "",
  phone: settings.phone ?? "",
  email: settings.email ?? "",
  days: ((Array.isArray(settings.working_days) ? settings.working_days : []) as number[]).slice().sort(),
  open: toMinutes(settings.open_time) || 9 * 60,
  close: toMinutes(settings.close_time) || 20 * 60,
  slot: settings.slot_minutes ?? 15,
});

/** 540 → "09:00". */
const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function validate(draft: Draft): Partial<Record<ErrorKey, string>> {
  const errors: Partial<Record<ErrorKey, string>> = {};
  if (draft.name.trim().length < 2) errors.name = "Enter the clinic's name.";
  if (draft.email && !EMAIL.test(draft.email.trim())) errors.email = "Enter a valid email address.";
  if (draft.phone.trim() && !isClinicPhone(draft.phone)) errors.phone = CLINIC_PHONE_MESSAGE;
  if (draft.address.length > ADDRESS_MAX)
    errors.address = `Keep the address under ${ADDRESS_MAX} characters.`;
  if (!draft.days.length) errors.days = "Pick at least one opening day.";
  if (draft.close <= draft.open) errors.hours = "Closing time must be after opening time.";
  return errors;
}

/** Django's field names → where the message shows. */
const SERVER_FIELD: Record<string, ErrorKey> = {
  name: "name",
  tagline: "tagline",
  address: "address",
  phone: "phone",
  email: "email",
  working_days: "days",
  open_time: "hours",
  close_time: "hours",
  slot_minutes: "slot",
};

/** The top of the prescription PDF, as rx.html lays it out. */
function Letterhead({ draft, logo }: { draft: Draft; logo: string | null }) {
  return (
    <figure aria-label="Letterhead preview">
      <div className="flex items-start gap-4 border-b-2 border-pine pb-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- an object URL or the session-protected logo
          <img src={logo} alt="" className="size-12 shrink-0 object-contain" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg leading-tight text-ink-heading">{draft.name || "Clinic name"}</p>
          {draft.tagline ? <p className="text-sm text-ink-muted">{draft.tagline}</p> : null}
          {draft.address ? (
            <p className="text-xs whitespace-pre-line text-ink-muted">{draft.address}</p>
          ) : null}
          {draft.phone || draft.email ? (
            <p className="text-xs text-ink-muted">{[draft.phone, draft.email].filter(Boolean).join(", ")}</p>
          ) : null}
        </div>
        <div className="shrink-0 text-right text-xs text-ink-body">
          <p className="font-display text-sm text-ink-heading">The doctor&apos;s name</p>
          <p>Qualification</p>
          <p className="text-ink-muted">Reg. no.</p>
        </div>
      </div>
      <figcaption className="mt-2 text-xs text-ink-muted">
        The top of every prescription PDF. The doctor&apos;s part comes from their profile.
      </figcaption>
    </figure>
  );
}

function SettingsEditor({ settings }: { settings: ClinicSettings }) {
  const queryClient = useQueryClient();
  const mounted = useMounted();
  const initial = toDraft(settings);
  const [draft, setDraft] = useState<Draft>(initial);
  const [logo, setLogo] = useState<{ file: File | null; preview: string | null; removed: boolean }>({
    file: null,
    preview: settings.logo_url,
    removed: false,
  });
  const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);

  const staff = useQuery<Paginated<Staff>, ApiError>({
    queryKey: ["staff", { is_active: "true", page_size: 100 }],
    queryFn: ({ signal }) =>
      api.get("/api/staff/", { params: { is_active: "true", page_size: 100 }, signal }),
  });
  const doctors = staff.data?.results ?? [];

  // Release a picked file's object URL when it's replaced or the page is left.
  useEffect(() => {
    const url = logo.file ? logo.preview : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [logo]);

  const change = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    // A field the person just changed is checked again on Save; clear its old message now.
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        delete next[key as ErrorKey];
        if (key === "open" || key === "close") delete next.hours;
      }
      return next;
    });
    setFailure(null);
  };

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || Boolean(logo.file) || logo.removed;

  const save = useMutation<ClinicSettings, ApiError, Draft>({
    mutationFn: async (data) => {
      let saved = await api.patch<ClinicSettings>("/api/clinic-settings/", {
        name: data.name,
        tagline: data.tagline,
        address: data.address,
        phone: data.phone,
        email: data.email,
        working_days: data.days,
        open_time: hhmm(data.open),
        close_time: hhmm(data.close),
        slot_minutes: data.slot,
        ...(logo.removed && !logo.file ? { logo: null } : {}),
      });
      if (logo.file) {
        const body = new FormData();
        body.append("logo", logo.file);
        saved = await api.patch<ClinicSettings>("/api/clinic-settings/", body);
      }
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["clinic-settings"], saved);
      void queryClient.invalidateQueries({ queryKey: ["slots"] });
      toast.success("Clinic settings saved.");
      // The editor is keyed by updated_at, so it starts again from what was saved.
    },
    onError: (error) => {
      const placed: Partial<Record<ErrorKey, string>> = {};
      for (const [name, messages] of Object.entries(error.errors ?? {})) {
        const key = SERVER_FIELD[name];
        if (key) placed[key] = messages.join(" ");
      }
      setErrors(placed);
      setFailure(
        isApiError(error)
          ? Object.keys(placed).length
            ? "Fix the marked lines, then save again."
            : error.detail
          : "Can't reach the server.",
      );
    },
  });

  const submit = () => {
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      setFailure("Fix the marked lines, then save again.");
      return;
    }
    save.mutate(draft);
  };
  const discard = () => {
    setDraft(initial);
    setLogo({ file: null, preview: settings.logo_url, removed: false });
    setErrors({});
    setFailure(null);
  };
  const pickLogo = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > MAX_LOGO) {
      toast.error("The logo can be at most 2 MB.");
      return;
    }
    // Django's limit on the longer side (apps/clinic/serializers.py MAX_LOGO_SIDE).
    try {
      const bitmap = await createImageBitmap(file);
      const side = Math.max(bitmap.width, bitmap.height);
      bitmap.close();
      if (side > MAX_LOGO_SIDE) {
        toast.error(
          `The logo can be at most ${MAX_LOGO_SIDE} pixels on its longer side (it is printed small).`,
        );
        return;
      }
    } catch {
      toast.error("This image can't be read.");
      return;
    }
    setLogo({ file, preview: URL.createObjectURL(file), removed: false });
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="grid items-center gap-x-8 gap-y-6 md:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,18rem)_minmax(0,1fr)]">
        <div className="space-y-2">
          <ClinicCard
            details={draft}
            errors={errors}
            logo={logo.preview}
            onChange={change}
            onPickLogo={(file) => void pickLogo(file)}
            onRemoveLogo={() => setLogo({ file: null, preview: null, removed: true })}
          />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm">
                <FileTextIcon /> See the prescription letterhead
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[26rem] max-w-[calc(100vw-2rem)]">
              <Letterhead draft={draft} logo={logo.preview} />
            </PopoverContent>
          </Popover>
        </div>

        <div>
          <ClinicClock
            open={draft.open}
            close={draft.close}
            slot={draft.slot}
            days={draft.days}
            staff={doctors}
            onChange={change}
          />
          {errors.hours ? (
            <p className="mt-2 text-center text-xs text-status-urgent-text">{errors.hours}</p>
          ) : null}
        </div>

        <div className="w-full space-y-4 md:col-span-2 xl:col-span-1">
          <div>
            <p id="days-label" className="mb-2 text-xs text-ink-muted">
              Open on
            </p>
            <div role="group" aria-labelledby="days-label" className="grid grid-cols-7 gap-1.5">
              {DAY_NAMES.map((name, weekday) => {
                const on = draft.days.includes(weekday);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    aria-label={name}
                    onClick={() =>
                      change({
                        days: on
                          ? draft.days.filter((day) => day !== weekday)
                          : [...draft.days, weekday].sort((a, b) => a - b),
                      })
                    }
                    className={cn(
                      "h-9 rounded-md text-xs font-medium transition-colors outline-none focus-visible:shadow-[var(--focus-ring)]",
                      on
                        ? "bg-accent-soft text-accent-text"
                        : "border border-dashed border-line-strong text-ink-muted hover:text-ink-heading",
                    )}
                  >
                    {name.slice(0, 3)}
                  </button>
                );
              })}
            </div>
            {errors.days ? <p className="mt-1 text-xs text-status-urgent-text">{errors.days}</p> : null}
          </div>
          <div>
            <p id="slot-label" className="mb-2 text-xs text-ink-muted">
              Appointment length, in minutes
            </p>
            <div role="group" aria-labelledby="slot-label" className="grid grid-cols-7 gap-1.5">
              {SLOTS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={draft.slot === minutes}
                  aria-label={`${minutes} minutes`}
                  onClick={() => change({ slot: minutes })}
                  className={cn(
                    "h-9 rounded-md text-xs font-medium transition-colors outline-none focus-visible:shadow-[var(--focus-ring)]",
                    draft.slot === minutes
                      ? "bg-accent-soft text-accent-text"
                      : "border border-line bg-card text-ink-muted hover:text-ink-heading",
                  )}
                >
                  {minutes}
                </button>
              ))}
            </div>
            {errors.slot ? <p className="mt-1 text-xs text-status-urgent-text">{errors.slot}</p> : null}
          </div>
          <p className="text-sm text-ink-body">
            {staff.data
              ? coverageSentence(doctors, { open: [draft.open, draft.close], days: draft.days })
              : " "}
          </p>
          <p className="text-xs text-ink-muted">
            Free appointment slots are cut from each doctor&apos;s weekly hours in steps of the appointment
            length.
          </p>
        </div>
      </div>

      {/* The save bar: slides up once something has changed. In a portal, because the page transition's
          transform would otherwise pin a fixed bar to the page instead of the window. */}
      {mounted
        ? createPortal(
            <AnimatePresence>
              {dirty || failure ? (
                <motion.div
                  initial={{ y: 80, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 80, opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  role="region"
                  aria-label="Unsaved changes"
                  className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-pill bg-inverse py-2 pr-2 pl-5 text-sm text-on-inverse-body shadow-card"
                >
                  {failure ? (
                    <span role="alert" className="flex items-center gap-2 text-on-inverse">
                      <AlertTriangleIcon aria-hidden className="size-4 text-on-inverse-accent" /> {failure}
                    </span>
                  ) : (
                    <span>You have unsaved changes</span>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={save.isPending}
                    className="border-on-inverse-line bg-transparent text-on-inverse hover:bg-inverse-raised hover:text-on-inverse"
                    onClick={discard}
                  >
                    Discard
                  </Button>
                  <Button size="sm" variant="inverse" loading={save.isPending} onClick={submit}>
                    {save.isPending ? "Saving…" : "Save settings"}
                  </Button>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}

export function ClinicSettingsPage() {
  const query = useQuery<ClinicSettings, ApiError>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get("/api/clinic-settings/"),
  });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError)
    return (
      <Empty className="rounded-lg border border-line bg-card">
        <EmptyHeader>
          <EmptyTitle>Couldn&apos;t load the settings</EmptyTitle>
          <EmptyDescription>{query.error.detail}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  return <SettingsEditor key={query.data.updated_at} settings={query.data} />;
}
