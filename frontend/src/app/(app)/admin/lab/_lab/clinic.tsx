"use client";

/**
 * Lab: three directions for Clinic settings (today three stacked form cards and a small letterhead
 * preview). Each edits the same draft (your real settings; nothing is saved here):
 * A, Edit on the paper: the page is a prescription sheet; type on the letterhead itself, click the
 *    logo slot, and the opening hours are the sheet's footer, which opens the hours editor.
 * B, The week you can shape: a compact details form beside the week; drag the opening and closing
 *    edges, click a day to open or close it, slots drawn as ticks, the effect said in a sentence
 *    (including the hours no doctor is in, from the staff rota).
 * C, Settings as a sentence: everything as one paragraph whose values are chips you click to change.
 */
import { useQuery } from "@tanstack/react-query";
import { ImageIcon, PencilIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { Hatch } from "@/components/analytics/hatch";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { ClinicSettings, Paginated } from "@/lib/patients/types";
import {
  DAY_NAMES,
  clockLabel,
  coverageSentence,
  dayList,
  doctorGaps,
  rangeLabel,
  toMinutes,
  type ClinicWeek,
} from "@/lib/staff/rota";
import type { Staff } from "@/lib/staff/types";
import { useMounted } from "@/hooks/use-mounted";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

interface Draft {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  days: number[];
  open: number;
  close: number;
  slot: number;
  logo: string | null;
}

const toDraft = (s: ClinicSettings): Draft => ({
  name: s.name ?? "",
  tagline: s.tagline ?? "",
  address: s.address ?? "",
  phone: s.phone ?? "",
  email: s.email ?? "",
  days: ((s.working_days ?? []) as number[]).slice().sort(),
  open: toMinutes(s.open_time) || 540,
  close: toMinutes(s.close_time) || 1200,
  slot: s.slot_minutes ?? 15,
  logo: s.logo_url ?? null,
});

const SLOTS = [5, 10, 15, 20, 30, 45, 60];
const TIMES = Array.from({ length: (23 - 6) * 4 + 1 }, (_, i) => 6 * 60 + i * 15);
const hoursSentence = (d: Draft) =>
  d.days.length
    ? `Open ${dayList(d.days, [0, 1, 2, 3, 4, 5, 6], false)}, ${rangeLabel([d.open, d.close])}`
    : "Closed every day";
const preview = () => toast.info("Lab preview: saving works on the real Clinic settings page.");

/** The opening-hours controls used by A's popover and C's chips. */
function HoursEditor({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Working days" className="flex flex-wrap gap-1.5">
        {DAY_NAMES.map((day, d) => {
          const on = draft.days.includes(d);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() =>
                set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() })
              }
              className={cn(
                "h-8 rounded-pill border px-3 text-xs font-medium",
                on
                  ? "border-transparent bg-accent-soft text-accent-text"
                  : "border-line-strong text-ink-muted",
              )}
            >
              {day.slice(0, 3)}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs text-ink-muted">
        {(
          [
            ["Opens", draft.open, (v: number) => set({ open: v })],
            ["Closes", draft.close, (v: number) => set({ close: v })],
          ] as const
        ).map(([label, value, change]) => (
          <label key={label} className="flex flex-col gap-1">
            {label}
            <select
              value={value}
              onChange={(e) => change(Number(e.target.value))}
              className="h-9 rounded-md border border-line-strong bg-subtle px-2 text-sm text-ink-heading"
            >
              {TIMES.map((t) => (
                <option key={t} value={t}>
                  {clockLabel(t)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="flex flex-col gap-1">
          Slots
          <select
            value={draft.slot}
            onChange={(e) => set({ slot: Number(e.target.value) })}
            className="h-9 rounded-md border border-line-strong bg-subtle px-2 text-sm text-ink-heading"
          >
            {SLOTS.map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- A: edit on the paper */

/** An input that looks like the printed text until you point at it or type in it. */
function PaperInput({
  value,
  onChange,
  label,
  className,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
  placeholder?: string;
}) {
  return (
    <input
      aria-label={label}
      value={value}
      placeholder={placeholder ?? label}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "-mx-1 w-full rounded-sm border border-transparent bg-transparent px-1 transition-colors outline-none placeholder:text-ink-muted/60 hover:border-dashed hover:border-line-strong focus:border-sage focus:bg-subtle",
        className,
      )}
    />
  );
}

export function OptionPaper({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-3 text-center text-sm text-ink-muted">
        Point at anything on the sheet to change it. This is how every prescription will look.
      </p>
      <div className="flex aspect-[1/1.25] flex-col rounded-sm border border-line bg-card p-8 shadow-card sm:p-10">
        <div className="flex items-start gap-5 border-b-2 border-pine pb-4">
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md border border-dashed border-line-strong text-ink-muted transition-colors hover:border-sage hover:text-ink-heading"
            aria-label={draft.logo ? "Replace the logo" : "Add a logo"}
          >
            {draft.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- object URL or the protected logo
              <img src={draft.logo} alt="" className="size-full object-contain p-1" />
            ) : (
              <span className="flex flex-col items-center gap-0.5 text-[10px]">
                <ImageIcon aria-hidden className="size-4" /> Logo
              </span>
            )}
          </button>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) set({ logo: URL.createObjectURL(f) });
            }}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <PaperInput
              value={draft.name}
              onChange={(name) => set({ name })}
              label="Clinic name"
              className="font-display text-2xl text-ink-heading"
            />
            <PaperInput
              value={draft.tagline}
              onChange={(tagline) => set({ tagline })}
              label="Tagline"
              className="text-sm text-ink-muted"
            />
            <PaperInput
              value={draft.address}
              onChange={(address) => set({ address })}
              label="Address"
              className="text-xs text-ink-muted"
            />
            <div className="flex gap-2">
              <PaperInput
                value={draft.phone}
                onChange={(phone) => set({ phone })}
                label="Phone"
                className="text-xs text-ink-muted"
              />
              <PaperInput
                value={draft.email}
                onChange={(email) => set({ email })}
                label="Email"
                className="text-xs text-ink-muted"
              />
            </div>
          </div>
          <div className="shrink-0 text-right text-xs text-ink-muted/80">
            <p className="font-display text-sm">The doctor&apos;s name</p>
            <p>Qualification</p>
            <p>Reg. no.</p>
            <p className="mt-1 text-[10px]">from each doctor&apos;s profile</p>
          </div>
        </div>
        {/* The body of a prescription, greyed: it comes from the visit. */}
        <div aria-hidden className="mt-6 space-y-3 opacity-40">
          <p className="font-display text-3xl">℞</p>
          {[80, 64, 72, 52].map((w, i) => (
            <span key={i} className="block h-2.5 rounded-pill bg-line-strong" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-auto pt-24">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="group flex w-full items-center justify-between gap-3 border-t border-line pt-3 text-left text-xs text-ink-muted transition-colors hover:text-ink-heading"
              >
                <span>
                  {hoursSentence(draft)}. Appointments in {draft.slot}-minute slots.
                </span>
                <PencilIcon
                  aria-hidden
                  className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <p className="mb-3 text-sm font-medium text-ink-heading">Opening hours</p>
              <HoursEditor draft={draft} set={set} />
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- B: the week you can shape */

const AXIS: [number, number] = [6 * 60, 23 * 60];

export function OptionWeek({
  draft,
  set,
  staff,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  staff: Staff[];
}) {
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<"open" | "close" | null>(null);
  const span = AXIS[1] - AXIS[0];
  const pct = (m: number) => ((m - AXIS[0]) / span) * 100;
  const snap = (m: number) => Math.round(m / 15) * 15;
  const fromPointer = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return null;
    return snap(AXIS[0] + ((event.clientY - box.top) / box.height) * span);
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const m = fromPointer(event);
    if (m === null) return;
    if (drag === "open") set({ open: Math.min(Math.max(AXIS[0], m), draft.close - 60) });
    else set({ close: Math.max(Math.min(AXIS[1], m), draft.open + 60) });
  };
  const keys = (which: "open" | "close") => (event: KeyboardEvent) => {
    const step = event.key === "ArrowUp" ? -15 : event.key === "ArrowDown" ? 15 : 0;
    if (!step) return;
    event.preventDefault();
    if (which === "open") set({ open: Math.min(Math.max(AXIS[0], draft.open + step), draft.close - 60) });
    else set({ close: Math.max(Math.min(AXIS[1], draft.close + step), draft.open + 60) });
  };
  const slotsPerDay = Math.floor((draft.close - draft.open) / draft.slot);
  const week: ClinicWeek = { open: [draft.open, draft.close], days: draft.days };

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-3">
        {(
          [
            ["Name", "name"],
            ["Tagline", "tagline"],
            ["Address", "address"],
            ["Phone", "phone"],
            ["Email", "email"],
          ] as const
        ).map(([label, key]) => (
          <label key={key} className="block text-xs text-ink-muted">
            {label}
            <input
              value={draft[key]}
              onChange={(e) => set({ [key]: e.target.value })}
              className="mt-1 h-10 w-full rounded-md border border-line-strong bg-subtle px-3 text-sm text-ink-heading outline-none focus-visible:shadow-[var(--focus-ring)]"
            />
          </label>
        ))}
      </div>

      <div>
        <p className="font-display text-2xl leading-snug text-ink-heading">
          {hoursSentence(draft)}: {slotsPerDay} {draft.slot}-minute slots a day for each doctor.
        </p>
        <p className="mt-1 text-sm text-ink-body">{coverageSentence(staff, week)}</p>

        <div className="mt-5 grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-x-2">
          <span />
          {DAY_NAMES.map((day, d) => {
            const on = draft.days.includes(d);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() })
                }
                className={cn(
                  "mb-2 h-8 rounded-pill text-xs font-medium transition-colors",
                  on
                    ? "bg-accent-soft text-accent-text"
                    : "border border-dashed border-line-strong text-ink-muted",
                )}
              >
                {day.slice(0, 3)}
              </button>
            );
          })}
          <div className="relative h-[26rem]" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => 6 + i)
              .filter((h) => h % 2 === 0)
              .map((h) => (
                <span
                  key={h}
                  className="absolute right-1 -translate-y-1/2 font-mono text-[10px] text-ink-muted"
                  style={{ top: `${pct(h * 60)}%` }}
                >
                  {clockLabel(h * 60)}
                </span>
              ))}
          </div>
          {DAY_NAMES.map((day, d) => {
            const on = draft.days.includes(d);
            return (
              <div
                key={day}
                ref={d === 0 ? track : undefined}
                className="relative h-[26rem] rounded-md bg-subtle/60"
                onPointerMove={move}
                onPointerUp={() => setDrag(null)}
                onPointerLeave={() => setDrag(null)}
              >
                {on ? (
                  <motion.div
                    layout
                    className="absolute inset-x-0 overflow-hidden rounded-md border border-chart-1/40 bg-accent-soft"
                    style={{ top: `${pct(draft.open)}%`, height: `${pct(draft.close) - pct(draft.open)}%` }}
                  >
                    {/* One tick per slot (every other tick for short slots). */}
                    {Array.from({ length: slotsPerDay }, (_, k) =>
                      draft.slot < 15 && k % 2 ? null : (
                        <span
                          key={k}
                          className="absolute inset-x-2 h-px bg-chart-1/25"
                          style={{ top: `${((k * draft.slot) / (draft.close - draft.open)) * 100}%` }}
                        />
                      ),
                    )}
                    {(["open", "close"] as const).map((which) => (
                      <span
                        key={which}
                        role="slider"
                        tabIndex={0}
                        aria-label={which === "open" ? "Opening time" : "Closing time"}
                        aria-valuetext={clockLabel(which === "open" ? draft.open : draft.close)}
                        aria-valuenow={which === "open" ? draft.open : draft.close}
                        aria-valuemin={AXIS[0]}
                        aria-valuemax={AXIS[1]}
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDrag(which);
                        }}
                        onPointerMove={move}
                        onPointerUp={() => setDrag(null)}
                        onKeyDown={keys(which)}
                        className={cn(
                          "absolute inset-x-0 flex h-4 cursor-ns-resize items-center justify-center outline-none focus-visible:bg-chart-1/20",
                          which === "open" ? "top-0" : "bottom-0",
                        )}
                      >
                        <span className="h-1 w-8 rounded-pill bg-chart-1" />
                      </span>
                    ))}
                  </motion.div>
                ) : (
                  <span className="absolute inset-0 overflow-hidden rounded-md opacity-60">
                    <Hatch />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Drag the top or bottom edge (or use the arrow keys on it) to change the hours for every open day.
          Choose a day to open or close it.
        </p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- C: settings as a sentence */

function Chip({
  label,
  value,
  children,
  mono,
}: {
  label: string;
  value: string;
  children: ReactNode;
  mono?: boolean;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${value || "not set"}. Change`}
          className={cn(
            "mx-0.5 inline rounded-md border-b-2 border-dashed border-sage/70 bg-accent-soft/60 [box-decoration-break:clone] px-1.5 text-left text-ink-heading transition-colors hover:bg-accent-soft",
            !value && "text-ink-muted",
            mono && "font-mono text-[0.8em]",
          )}
        >
          {value || `add ${label.toLowerCase()}`}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <p className="mb-2 text-sm font-medium text-ink-heading">{label}</p>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function ChipInput({
  value,
  onChange,
  multiline,
}: {
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  const cls =
    "w-full rounded-md border border-line-strong bg-subtle px-3 py-2 text-sm text-ink-heading outline-none focus-visible:shadow-[var(--focus-ring)]";
  return multiline ? (
    <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} className={cls} />
  ) : (
    <input value={value} onChange={(e) => onChange(e.target.value)} className={cn(cls, "h-10")} />
  );
}

export function OptionSentence({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const days = draft.days.length ? dayList(draft.days, [0, 1, 2, 3, 4, 5, 6], false) : "no day";
  return (
    <div className="max-w-3xl">
      <p className="font-display text-[1.9rem] leading-[1.45] text-ink-body">
        We are
        <Chip label="Name" value={draft.name}>
          <ChipInput value={draft.name} onChange={(name) => set({ name })} />
        </Chip>
        ,
        <Chip label="Tagline" value={draft.tagline}>
          <ChipInput value={draft.tagline} onChange={(tagline) => set({ tagline })} />
        </Chip>
        . You&apos;ll find us at
        <Chip label="Address" value={draft.address}>
          <ChipInput multiline value={draft.address} onChange={(address) => set({ address })} />
        </Chip>
        , on
        <Chip label="Phone" value={draft.phone} mono>
          <ChipInput value={draft.phone} onChange={(phone) => set({ phone })} />
        </Chip>
        or at
        <Chip label="Email" value={draft.email} mono>
          <ChipInput value={draft.email} onChange={(email) => set({ email })} />
        </Chip>
        . We&apos;re open
        <Chip label="Opening hours" value={days}>
          <HoursEditor draft={draft} set={set} />
        </Chip>
        from
        <Chip label="Opening hours" value={clockLabel(draft.open)}>
          <HoursEditor draft={draft} set={set} />
        </Chip>
        to
        <Chip label="Opening hours" value={clockLabel(draft.close)}>
          <HoursEditor draft={draft} set={set} />
        </Chip>
        , and patients book
        <Chip label="Slot length" value={`${draft.slot}-minute`}>
          <HoursEditor draft={draft} set={set} />
        </Chip>
        slots.
      </p>
      <p className="mt-6 text-sm text-ink-muted">
        Every underlined value can be changed. The logo and the letterhead preview sit below on the real page.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- shared for D, E, F */

function DetailsFields({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  return (
    <div className="space-y-3">
      {(
        [
          ["Name", "name"],
          ["Tagline", "tagline"],
          ["Address", "address"],
          ["Phone", "phone"],
          ["Email", "email"],
        ] as const
      ).map(([label, key]) => (
        <label key={key} className="block text-xs text-ink-muted">
          {label}
          <input
            value={draft[key]}
            onChange={(e) => set({ [key]: e.target.value })}
            className="mt-1 h-10 w-full rounded-md border border-line-strong bg-subtle px-3 text-sm text-ink-heading outline-none focus-visible:shadow-[var(--focus-ring)]"
          />
        </label>
      ))}
    </div>
  );
}

/** Weekday (0 = Monday) and minutes after midnight, in clinic time. */
function clinicClock(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function openStatus(draft: Draft, now: Date): { open: boolean; text: string } {
  const { weekday, minutes } = clinicClock(now);
  if (draft.days.includes(weekday) && minutes >= draft.open && minutes < draft.close)
    return { open: true, text: `Open now, until ${clockLabel(draft.close)}` };
  for (let ahead = 0; ahead < 8; ahead++) {
    const d = (weekday + ahead) % 7;
    if (!draft.days.includes(d)) continue;
    if (ahead === 0 && minutes >= draft.open) continue;
    const when = ahead === 0 ? "today" : ahead === 1 ? "tomorrow" : DAY_NAMES[d];
    return { open: false, text: `Closed now, opens ${when} at ${clockLabel(draft.open)}` };
  }
  return { open: false, text: "Closed every day" };
}

/* ---------------------------------------------------------------- D: the clinic's signboard */

function SignInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <input
      aria-label={label}
      value={value}
      placeholder={label}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "-mx-1 w-full rounded-sm border border-transparent bg-transparent px-1 text-center transition-colors outline-none placeholder:text-on-inverse-body/50 hover:border-dashed hover:border-on-inverse-line focus:border-on-inverse-accent",
        className,
      )}
    />
  );
}

export function OptionSign({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const now = useNow(30_000);
  const status = now ? openStatus(draft, now) : null;
  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-lg bg-inverse px-8 pt-10 pb-8 text-center text-on-inverse-body shadow-card sm:px-12">
        <span className="mx-auto grid size-14 place-items-center overflow-hidden rounded-pill border border-on-inverse-line">
          {draft.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the protected logo
            <img src={draft.logo} alt="" className="size-full object-contain p-1.5" />
          ) : (
            <ImageIcon aria-hidden className="size-5 opacity-60" />
          )}
        </span>
        <SignInput
          label="Clinic name"
          value={draft.name}
          onChange={(name) => set({ name })}
          className="mt-4 font-display text-4xl text-on-inverse sm:text-5xl"
        />
        <SignInput
          label="Tagline"
          value={draft.tagline}
          onChange={(tagline) => set({ tagline })}
          className="mt-1 text-base text-on-inverse-body"
        />
        <div className="mx-auto mt-6 h-px w-16 bg-on-inverse-line" />
        <SignInput
          label="Address"
          value={draft.address}
          onChange={(address) => set({ address })}
          className="mt-5 text-sm"
        />
        <div className="mx-auto flex max-w-md gap-3">
          <SignInput
            label="Phone"
            value={draft.phone}
            onChange={(phone) => set({ phone })}
            className="text-sm"
          />
          <SignInput
            label="Email"
            value={draft.email}
            onChange={(email) => set({ email })}
            className="text-sm"
          />
        </div>

        {/* The door plaque. */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="mx-auto mt-8 block w-full max-w-xs rounded-md border border-on-inverse-line px-5 py-4 text-left transition-colors hover:bg-inverse-raised"
            >
              <span className="flex items-center justify-between text-xs tracking-wide text-on-inverse-accent">
                Opening hours <PencilIcon aria-hidden className="size-3.5" />
              </span>
              <span className="mt-2 block space-y-0.5 text-sm">
                {DAY_NAMES.map((day, d) => (
                  <span key={day} className="flex justify-between gap-4">
                    <span>{day}</span>
                    <span className={draft.days.includes(d) ? "text-on-inverse" : "opacity-60"}>
                      {draft.days.includes(d) ? rangeLabel([draft.open, draft.close]) : "Closed"}
                    </span>
                  </span>
                ))}
              </span>
              <span className="mt-2 block text-xs opacity-70">{draft.slot}-minute appointments</span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-80">
            <p className="mb-3 text-sm font-medium text-ink-heading">Opening hours</p>
            <HoursEditor draft={draft} set={set} />
          </PopoverContent>
        </Popover>

        <p className="mt-6 flex min-h-5 items-center justify-center gap-2 text-sm text-on-inverse">
          {status ? (
            <>
              <span className="relative size-2.5">
                <span
                  className={cn(
                    "absolute inset-0 rounded-full",
                    status.open ? "bg-sage" : "bg-on-inverse-body/50",
                  )}
                />
                {status.open ? (
                  <span className="absolute inset-0 rounded-full bg-sage motion-safe:animate-[lab-pulse_1.8s_ease-out_infinite]" />
                ) : null}
              </span>
              {status.text}
            </>
          ) : null}
        </p>
      </div>
      <p className="mt-3 text-center text-sm text-ink-muted">
        Point at any line of the sign to change it; the plaque opens the hours.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- E: where it shows */

type Area = "letterhead" | "booking" | "portal";
const AREAS: Record<keyof Draft, Area[]> = {
  name: ["letterhead", "portal"],
  tagline: ["letterhead", "portal"],
  address: ["letterhead"],
  phone: ["letterhead", "portal"],
  email: ["letterhead"],
  logo: ["letterhead", "portal"],
  days: ["booking"],
  open: ["booking"],
  close: ["booking"],
  slot: ["booking"],
};

function Preview({ title, pulse, children }: { title: string; pulse: number; children: ReactNode }) {
  return (
    <figure className="relative">
      <figcaption className="mb-1.5 text-xs text-ink-muted">{title}</figcaption>
      <div className="relative rounded-md border border-line bg-paper p-4">
        {children}
        {pulse ? (
          <motion.span
            key={pulse}
            aria-hidden
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
            className="pointer-events-none absolute -inset-px rounded-md ring-2 ring-sage"
          />
        ) : null}
      </div>
    </figure>
  );
}

export function OptionWhere({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const [pulses, setPulses] = useState<Record<Area, number>>({ letterhead: 0, booking: 0, portal: 0 });
  const change = (patch: Partial<Draft>) => {
    set(patch);
    setPulses((p) => {
      const next = { ...p };
      for (const key of Object.keys(patch) as (keyof Draft)[]) for (const area of AREAS[key]) next[area] += 1;
      return next;
    });
  };
  const firstDay = draft.days[0];
  const slots: number[] = [];
  for (let t = draft.open; t + draft.slot <= draft.close; t += draft.slot) slots.push(t);
  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-6">
        <DetailsFields draft={draft} set={change} />
        <div>
          <p className="mb-2 text-xs text-ink-muted">Opening hours</p>
          <HoursEditor draft={draft} set={change} />
        </div>
      </div>
      <div className="space-y-6">
        <Preview title="On every prescription" pulse={pulses.letterhead}>
          <div className="flex items-start gap-3 border-b-2 border-pine pb-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-sm border border-line text-ink-muted">
              <ImageIcon aria-hidden className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg text-ink-heading">
                {draft.name || "Clinic name"}
              </span>
              <span className="block text-xs text-ink-muted">{draft.tagline}</span>
              <span className="block text-[11px] text-ink-muted">
                {[draft.address, draft.phone, draft.email].filter(Boolean).join(", ")}
              </span>
            </span>
          </div>
        </Preview>
        <Preview title="When a patient books" pulse={pulses.booking}>
          {firstDay === undefined ? (
            <p className="text-sm text-ink-muted">No open days: patients can&apos;t book.</p>
          ) : (
            <>
              <p className="text-sm text-ink-heading">
                {DAY_NAMES[firstDay]}: {slots.length} times to choose from, every {draft.slot} minutes
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {slots.slice(0, 14).map((t) => (
                  <span
                    key={t}
                    className="rounded-pill border border-line-strong bg-card px-2.5 py-1 font-mono text-[11px] text-ink-body"
                  >
                    {clockLabel(t)}
                  </span>
                ))}
                {slots.length > 14 ? (
                  <span className="px-1 py-1 text-[11px] text-ink-muted">and {slots.length - 14} more</span>
                ) : null}
              </div>
              <p className="mt-2 text-[11px] text-ink-muted">For each doctor, within their own shifts.</p>
            </>
          )}
        </Preview>
        <Preview title="At the top of the patient portal" pulse={pulses.portal}>
          <div className="flex items-center justify-between gap-3 rounded-sm bg-inverse px-4 py-3 text-on-inverse-body">
            <span>
              <span className="block font-display text-base text-on-inverse">
                {draft.name || "Clinic name"}
              </span>
              <span className="block text-[11px]">{draft.tagline}</span>
            </span>
            <span className="font-mono text-[11px]">{draft.phone}</span>
          </div>
        </Preview>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- F: the clock */

const R = 112;
const CX = 160;
const angleOf = (m: number) => (m / 1440) * 2 * Math.PI - Math.PI / 2;
const at = (m: number, r = R) => [CX + r * Math.cos(angleOf(m)), CX + r * Math.sin(angleOf(m))] as const;

export function OptionDial({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<"open" | "close" | null>(null);
  const now = useNow(60_000);
  const nowMinutes = now ? clinicClock(now).minutes : null;
  const toMinutesFrom = (event: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return null;
    const x = ((event.clientX - box.left) / box.width) * 320 - CX;
    const y = ((event.clientY - box.top) / box.height) * 320 - CX;
    const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
    return Math.round(((turn / (2 * Math.PI)) * 1440) / 15) * 15;
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const m = toMinutesFrom(event);
    if (m === null) return;
    if (drag === "open") set({ open: Math.min(m, draft.close - 60) });
    else set({ close: Math.max(Math.min(m, 1440 - 15), draft.open + 60) });
  };
  const keys = (which: "open" | "close") => (event: KeyboardEvent) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? 15
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -15
          : 0;
    if (!step) return;
    event.preventDefault();
    if (which === "open") set({ open: Math.max(0, Math.min(draft.open + step, draft.close - 60)) });
    else set({ close: Math.min(1425, Math.max(draft.close + step, draft.open + 60)) });
  };
  const [x0, y0] = at(draft.open);
  const [x1, y1] = at(draft.close);
  const large = draft.close - draft.open > 720 ? 1 : 0;
  const slots: number[] = [];
  for (let t = draft.open; t < draft.close; t += draft.slot) slots.push(t);
  const hours = (draft.close - draft.open) / 60;

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <DetailsFields draft={draft} set={set} />
      <div className="flex flex-col items-center">
        <svg
          ref={svg}
          viewBox="0 0 320 320"
          className="w-full max-w-sm touch-none select-none"
          onPointerMove={move}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => setDrag(null)}
        >
          <circle cx={CX} cy={CX} r={R} fill="none" className="stroke-subtle" strokeWidth={22} />
          {Array.from({ length: 24 }, (_, h) => {
            const [ax, ay] = at(h * 60, R + 16);
            const [bx, by] = at(h * 60, R + (h % 6 ? 20 : 24));
            return (
              <line
                key={h}
                x1={ax}
                y1={ay}
                x2={bx}
                y2={by}
                className="stroke-line-strong"
                strokeWidth={h % 6 ? 1 : 1.5}
              />
            );
          })}
          {[0, 6, 12, 18].map((h) => {
            const [lx, ly] = at(h * 60, R + 36);
            return (
              <text
                key={h}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink-muted font-mono text-[10px]"
              >
                {clockLabel(h * 60)}
              </text>
            );
          })}
          <path
            d={`M ${x0} ${y0} A ${R} ${R} 0 ${large} 1 ${x1} ${y1}`}
            fill="none"
            className="stroke-accent-soft"
            strokeWidth={22}
            strokeLinecap="round"
          />
          {slots.length <= 120
            ? slots.map((t) => {
                const [sx, sy] = at(t);
                return <circle key={t} cx={sx} cy={sy} r={1.6} className="fill-chart-1" />;
              })
            : null}
          {nowMinutes !== null ? (
            <line
              x1={CX}
              y1={CX}
              x2={at(nowMinutes, R - 18)[0]}
              y2={at(nowMinutes, R - 18)[1]}
              className="stroke-clay"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          ) : null}
          <circle cx={CX} cy={CX} r={3} className="fill-clay" />
          {(["open", "close"] as const).map((which) => {
            const [hx, hy] = which === "open" ? [x0, y0] : [x1, y1];
            const value = which === "open" ? draft.open : draft.close;
            return (
              <g
                key={which}
                role="slider"
                tabIndex={0}
                aria-label={which === "open" ? "Opening time" : "Closing time"}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={1440}
                aria-valuetext={clockLabel(value)}
                onPointerDown={(e) => {
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  setDrag(which);
                }}
                onKeyDown={keys(which)}
                className="cursor-grab outline-none [&:focus-visible>circle]:stroke-sage"
              >
                <circle cx={hx} cy={hy} r={13} className="fill-card stroke-chart-1" strokeWidth={2.5} />
                <circle cx={hx} cy={hy} r={4} className="fill-chart-1" />
              </g>
            );
          })}
          <text x={CX} y={CX - 26} textAnchor="middle" className="fill-ink-heading font-display text-[20px]">
            {rangeLabel([draft.open, draft.close])}
          </text>
          <text x={CX} y={CX + 30} textAnchor="middle" className="fill-ink-muted text-[11px]">
            {hours % 1 ? hours.toFixed(1) : hours} hours, {slots.length} slots
          </text>
        </svg>
        <div role="group" aria-label="Working days" className="mt-2 flex flex-wrap justify-center gap-1.5">
          {DAY_NAMES.map((day, d) => {
            const on = draft.days.includes(d);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() })
                }
                className={cn(
                  "h-8 rounded-pill border px-3 text-xs font-medium",
                  on
                    ? "border-transparent bg-accent-soft text-accent-text"
                    : "border-dashed border-line-strong text-ink-muted",
                )}
              >
                {day.slice(0, 3)}
              </button>
            );
          })}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
          Slots of
          <select
            value={draft.slot}
            onChange={(e) => set({ slot: Number(e.target.value) })}
            className="h-8 rounded-md border border-line-strong bg-subtle px-2 text-sm text-ink-heading"
          >
            {SLOTS.map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
        <p className="mt-3 text-xs text-ink-muted">
          Drag either end of the arc, or use the arrow keys on it. The clay hand is now.
        </p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- G: clock and card */

/** One line of the clinic card: reads as text, turns into a field on click; Enter or leaving keeps it. */
function CardLine({
  label,
  value,
  onChange,
  className,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
  multiline?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const field =
    "w-full rounded-sm border border-sage bg-subtle px-2 py-1 text-ink-heading outline-none shadow-[var(--focus-ring)]";
  if (editing)
    return multiline ? (
      <textarea
        autoFocus
        aria-label={label}
        rows={2}
        defaultValue={value}
        onBlur={(e) => {
          onChange(e.target.value.trim());
          setEditing(false);
        }}
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        className={cn(field, "text-sm")}
      />
    ) : (
      <input
        autoFocus
        aria-label={label}
        defaultValue={value}
        onBlur={(e) => {
          onChange(e.target.value.trim());
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setEditing(false);
        }}
        className={cn(field, className)}
      />
    );
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={`${label}: ${value || "not set"}. Edit`}
      className={cn(
        "group -mx-2 flex w-[calc(100%+1rem)] items-start justify-between gap-2 rounded-sm px-2 py-1 text-left transition-colors hover:bg-subtle",
        className,
      )}
    >
      <span className={cn("min-w-0", !value && "text-ink-muted")}>
        {value || `Add ${label.toLowerCase()}`}
      </span>
      <PencilIcon
        aria-hidden
        className="mt-1 size-3.5 shrink-0 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100"
      />
    </button>
  );
}

export function OptionClockCard({
  draft,
  set,
  staff,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  staff: Staff[];
}) {
  const svg = useRef<SVGSVGElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState<"open" | "close" | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const now = useNow(60_000);
  const nowMinutes = now ? clinicClock(now).minutes : null;
  const C = 170;
  const RH = 122; // the opening-hours ring
  const RD = 98; // the doctors ring
  const ang = (m: number) => (m / 1440) * 2 * Math.PI - Math.PI / 2;
  const pt = (m: number, r: number) => [C + r * Math.cos(ang(m)), C + r * Math.sin(ang(m))] as const;
  const arc = (a: number, b: number, r: number) => {
    const [x0, y0] = pt(a, r);
    const [x1, y1] = pt(b, r);
    return `M ${x0} ${y0} A ${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const minutesAt = (event: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return null;
    const x = ((event.clientX - box.left) / box.width) * 388 - 24 - C;
    const y = ((event.clientY - box.top) / box.height) * 340 - C;
    const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
    return Math.round(((turn / (2 * Math.PI)) * 1440) / 15) * 15;
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const m = minutesAt(event);
    if (m === null) return;
    if (drag === "open") set({ open: Math.min(m, draft.close - 60) });
    else set({ close: Math.max(Math.min(m, 1425), draft.open + 60) });
  };
  const keys = (which: "open" | "close") => (event: KeyboardEvent) => {
    const step = ["ArrowRight", "ArrowUp"].includes(event.key)
      ? 15
      : ["ArrowLeft", "ArrowDown"].includes(event.key)
        ? -15
        : 0;
    if (!step) return;
    event.preventDefault();
    if (which === "open") set({ open: Math.max(0, Math.min(draft.open + step, draft.close - 60)) });
    else set({ close: Math.min(1425, Math.max(draft.close + step, draft.open + 60)) });
  };

  const week: ClinicWeek = { open: [draft.open, draft.close], days: draft.days };
  const shownDay = day !== null && draft.days.includes(day) ? day : draft.days[0];
  const gaps = shownDay === undefined ? [] : doctorGaps(staff, week, shownDay);
  const slots = Math.floor((draft.close - draft.open) / draft.slot);
  const hours = (draft.close - draft.open) / 60;
  const stepDay = (dir: 1 | -1) => {
    if (!draft.days.length || shownDay === undefined) return;
    const i = draft.days.indexOf(shownDay);
    setDay(draft.days[(i + dir + draft.days.length) % draft.days.length]);
  };

  return (
    <div className="grid items-center gap-x-8 gap-y-6 md:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,18rem)_minmax(0,1fr)]">
      {/* The clinic card. */}
      <div className="rounded-lg border border-line bg-card p-5 shadow-card">
        <button
          type="button"
          onClick={() => file.current?.click()}
          aria-label={draft.logo ? "Replace the logo" : "Add a logo"}
          className="grid size-14 place-items-center overflow-hidden rounded-pill border border-dashed border-line-strong text-ink-muted transition-colors hover:border-sage hover:text-ink-heading"
        >
          {draft.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- object URL or the protected logo
            <img src={draft.logo} alt="" className="size-full object-contain p-1.5" />
          ) : (
            <ImageIcon aria-hidden className="size-5" />
          )}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) set({ logo: URL.createObjectURL(f) });
          }}
        />
        <div className="mt-3 space-y-0.5">
          <CardLine
            label="Name"
            value={draft.name}
            onChange={(name) => set({ name })}
            className="font-display text-2xl leading-tight text-ink-heading"
          />
          <CardLine
            label="Tagline"
            value={draft.tagline}
            onChange={(tagline) => set({ tagline })}
            className="text-sm text-ink-body"
          />
        </div>
        <div className="mt-3 space-y-0.5 border-t border-line-soft pt-3 text-sm text-ink-body">
          <CardLine
            label="Address"
            value={draft.address}
            onChange={(address) => set({ address })}
            multiline
          />
          <CardLine
            label="Phone"
            value={draft.phone}
            onChange={(phone) => set({ phone })}
            className="font-mono text-[13px]"
          />
          <CardLine label="Email" value={draft.email} onChange={(email) => set({ email })} />
        </div>
        <p className="mt-4 text-xs text-ink-muted">
          Click any line to change it. This is how it prints on prescriptions.
        </p>
      </div>

      {/* The clock. */}
      <div className="flex flex-col items-center">
        <svg
          ref={svg}
          viewBox="-24 0 388 340"
          className="w-full max-w-[18rem] touch-none select-none"
          onPointerMove={move}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => setDrag(null)}
          aria-label={`Opening hours ${rangeLabel([draft.open, draft.close])}`}
        >
          <circle cx={C} cy={C} r={RH} fill="none" className="stroke-subtle" strokeWidth={24} />
          {Array.from({ length: 24 }, (_, h) => {
            const [ax, ay] = pt(h * 60, RH + 18);
            const [bx, by] = pt(h * 60, RH + (h % 6 ? 22 : 27));
            return (
              <line
                key={h}
                x1={ax}
                y1={ay}
                x2={bx}
                y2={by}
                className="stroke-line-strong"
                strokeWidth={h % 6 ? 1 : 1.5}
              />
            );
          })}
          {[0, 6, 12, 18].map((h) => {
            const [lx, ly] = pt(h * 60, RH + 40);
            return (
              <text
                key={h}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink-muted font-mono text-[13px]"
              >
                {clockLabel(h * 60)}
              </text>
            );
          })}
          {/* Opening hours. */}
          <path
            d={arc(draft.open, draft.close, RH)}
            fill="none"
            className="stroke-accent-soft"
            strokeWidth={24}
            strokeLinecap="round"
          />
          {Array.from({ length: slots }, (_, k) => {
            const [sx, sy] = pt(draft.open + k * draft.slot, RH);
            return slots <= 120 ? (
              <circle key={k} cx={sx} cy={sy} r={1.5} className="fill-chart-1/70" />
            ) : null;
          })}
          {/* Doctors in, for the chosen day: pine where a doctor is in, clay where nobody is. */}
          {shownDay !== undefined ? (
            <>
              <path
                d={arc(draft.open, draft.close, RD)}
                fill="none"
                className="stroke-chart-1 dark:stroke-chart-1/60"
                strokeWidth={6}
                strokeLinecap="round"
              />
              {gaps.map(([a, b]) => (
                <path key={a} d={arc(a, b, RD)} fill="none" className="stroke-clay" strokeWidth={6} />
              ))}
            </>
          ) : null}
          {nowMinutes !== null ? (
            <line
              x1={C}
              y1={C}
              x2={pt(nowMinutes, RD - 14)[0]}
              y2={pt(nowMinutes, RD - 14)[1]}
              className="stroke-clay/70"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          ) : null}
          <circle cx={C} cy={C} r={2.5} className="fill-clay" />
          {(["open", "close"] as const).map((which) => {
            const value = which === "open" ? draft.open : draft.close;
            const [hx, hy] = pt(value, RH);
            return (
              <g
                key={which}
                role="slider"
                tabIndex={0}
                aria-label={which === "open" ? "Opening time" : "Closing time"}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={1440}
                aria-valuetext={clockLabel(value)}
                onPointerDown={(e) => {
                  (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  setDrag(which);
                }}
                onKeyDown={keys(which)}
                className="cursor-grab outline-none [&:focus-visible>circle:first-child]:stroke-sage"
              >
                <circle cx={hx} cy={hy} r={14} className="fill-card stroke-chart-1" strokeWidth={2.5} />
                <text
                  x={hx}
                  y={hy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="pointer-events-none fill-ink-heading text-[9px] font-medium"
                >
                  {which === "open" ? "Open" : "Close"}
                </text>
              </g>
            );
          })}
          <text x={C} y={C - 10} textAnchor="middle" className="fill-ink-heading font-display text-[30px]">
            {rangeLabel([draft.open, draft.close])}
          </text>
          <text x={C} y={C + 20} textAnchor="middle" className="fill-ink-muted text-[14px]">
            {hours % 1 ? hours.toFixed(1) : hours} hours, {slots} slots
          </text>
        </svg>

        {/* The doctors ring's day, and its legend. */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          {shownDay !== undefined ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => stepDay(-1)}
                className="grid size-6 place-items-center rounded-pill hover:bg-subtle"
              >
                ‹
              </button>
              <span className="w-32 text-center whitespace-nowrap text-ink-heading">
                Doctors, {DAY_NAMES[shownDay]}
              </span>
              <button
                type="button"
                aria-label="Next day"
                onClick={() => stepDay(1)}
                className="grid size-6 place-items-center rounded-pill hover:bg-subtle"
              >
                ›
              </button>
            </span>
          ) : null}
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-4 rounded-pill bg-chart-1" /> A doctor is in
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-4 rounded-pill bg-clay" /> No doctor
          </span>
        </div>
      </div>

      {/* Days, appointment length and the doctor gaps. */}
      <div className="w-full space-y-4 md:col-span-2 xl:col-span-1">
        <div>
          <p className="mb-2 text-xs text-ink-muted">Open on</p>
          <div role="group" aria-label="Working days" className="grid grid-cols-7 gap-1.5">
            {DAY_NAMES.map((name, d) => {
              const on = draft.days.includes(d);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() })
                  }
                  className={cn(
                    "h-9 rounded-md text-xs font-medium transition-colors",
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
        </div>
        <div>
          <p className="mb-2 text-xs text-ink-muted">Appointment length, in minutes</p>
          <div role="group" aria-label="Appointment length" className="grid grid-cols-7 gap-1.5">
            {SLOTS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={draft.slot === m}
                onClick={() => set({ slot: m })}
                className={cn(
                  "h-9 rounded-md text-xs font-medium whitespace-nowrap transition-colors",
                  draft.slot === m
                    ? "bg-accent-soft text-accent-text"
                    : "border border-line bg-card text-ink-muted hover:text-ink-heading",
                )}
              >
                {m}
                <span className="sr-only"> minutes</span>
              </button>
            ))}
          </div>
        </div>
        <p className="text-sm text-ink-body">{coverageSentence(staff, week)}</p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

const OPTIONS = [
  {
    key: "G",
    title: "Clock and card (new)",
    idea: "The clock with a doctors ring that shows the gaps, the clinic as a card you click to edit, days and slot length as one-click pills.",
  },
  {
    key: "A",
    title: "Edit on the paper",
    idea: "The page is a prescription sheet: type on the letterhead itself; the hours are the sheet's footer.",
  },
  {
    key: "B",
    title: "The week you can shape",
    idea: "Drag the opening and closing edges, open or close days, slots as ticks, the effect in a sentence.",
  },
  {
    key: "C",
    title: "Settings as a sentence",
    idea: "One paragraph whose values are chips you click to change.",
  },
  {
    key: "D",
    title: "The clinic's signboard",
    idea: "The sign at the door: edit on it; the hours are a door plaque; a lamp says whether you're open now.",
  },
  {
    key: "E",
    title: "Where it shows",
    idea: "A compact form beside live previews of every place a setting appears; each flashes when a change reaches it.",
  },
  {
    key: "F",
    title: "The clock",
    idea: "Opening hours as an arc on a 24-hour clock: drag either end; slots as dots; the clay hand is now.",
  },
];

export function ClinicLab() {
  const settings = useQuery<ClinicSettings>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get("/api/clinic-settings/"),
  });
  const staff = useQuery<Paginated<Staff>>({
    queryKey: ["staff", { is_active: "true", page_size: 100 }],
    queryFn: ({ signal }) =>
      api.get("/api/staff/", { params: { is_active: "true", page_size: 100 }, signal }),
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const mounted = useMounted();
  const current = draft ?? (settings.data ? toDraft(settings.data) : null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...(d ?? toDraft(settings.data!)), ...patch }));

  return (
    <div className="space-y-16 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-ink-heading">Clinic settings</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-body">
            Seven directions, all editing the same draft of your real settings (change one, the others
            follow). Nothing is saved here.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={!draft} onClick={() => setDraft(null)}>
            Discard changes
          </Button>
          <Button disabled={!draft} onClick={preview}>
            Save settings
          </Button>
        </div>
      </div>
      {!current ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : (
        OPTIONS.map((option) => (
          <section key={option.key} aria-labelledby={`cl-${option.key}`}>
            <h3 id={`cl-${option.key}`} className="font-sans text-sm font-medium text-ink-heading">
              {option.key}. {option.title}
              <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
            </h3>
            <div className="mt-4 rounded-lg border border-dashed border-line-strong p-6">
              {option.key === "G" ? (
                <OptionClockCard draft={current} set={set} staff={staff.data?.results ?? []} />
              ) : option.key === "A" ? (
                <OptionPaper draft={current} set={set} />
              ) : option.key === "B" ? (
                <OptionWeek draft={current} set={set} staff={staff.data?.results ?? []} />
              ) : option.key === "C" ? (
                <OptionSentence draft={current} set={set} />
              ) : option.key === "D" ? (
                <OptionSign draft={current} set={set} />
              ) : option.key === "E" ? (
                <OptionWhere draft={current} set={set} />
              ) : (
                <OptionDial draft={current} set={set} />
              )}
            </div>
          </section>
        ))
      )}

      {/* The save bar: slides up only once something has changed. In a portal, because the page
          transition's transform would otherwise pin a fixed bar to the page instead of the window. */}
      {mounted
        ? createPortal(
            <AnimatePresence>
              {draft ? (
                <motion.div
                  initial={{ y: 80, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 80, opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-pill bg-inverse py-2 pr-2 pl-5 text-sm text-on-inverse-body shadow-card"
                  role="region"
                  aria-label="Unsaved changes"
                >
                  <span>You have unsaved changes</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-on-inverse-line bg-transparent text-on-inverse hover:bg-inverse-raised hover:text-on-inverse"
                    onClick={() => setDraft(null)}
                  >
                    Discard
                  </Button>
                  <Button size="sm" variant="inverse" onClick={preview}>
                    Save settings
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
