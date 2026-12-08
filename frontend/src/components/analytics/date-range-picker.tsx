"use client";

/** 7 / 30 / 90 days as a pill segment, or a custom range picked on a two-month calendar. */
import { format, parseISO } from "date-fns";
import { CalendarRangeIcon } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRESETS, presetRange, type Range } from "@/lib/analytics/types";
import { clinicToday } from "@/lib/patients/format";
import { cn } from "@/lib/utils";

const iso = (date: Date) => format(date, "yyyy-MM-dd");
const MAX_DAYS = 366;

export function DateRangePicker({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const today = parseISO(clinicToday());
  const custom = value.preset === "custom";

  const segment = (active: boolean) =>
    cn(
      "h-8 rounded-pill px-3.5 text-xs font-medium whitespace-nowrap transition-colors",
      active ? "bg-subtle text-ink-heading shadow-highlight" : "text-ink-muted hover:text-ink-heading",
    );

  return (
    <div
      role="group"
      aria-label="Period"
      className="inline-flex flex-wrap rounded-pill border border-line bg-card p-1"
    >
      {PRESETS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={value.preset === days}
          onClick={() => onChange(presetRange(days))}
          className={segment(value.preset === days)}
        >
          {days} days
        </button>
      ))}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setDraft({ from: parseISO(value.from), to: parseISO(value.to) });
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-pressed={custom}
            className={cn(segment(custom), "inline-flex items-center gap-1.5")}
          >
            <CalendarRangeIcon aria-hidden className="size-3.5" />
            {custom
              ? `${format(parseISO(value.from), "d MMM")} – ${format(parseISO(value.to), "d MMM")}`
              : "Custom"}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto p-3">
          <Calendar
            mode="range"
            numberOfMonths={2}
            selected={draft}
            onSelect={setDraft}
            defaultMonth={draft?.from}
            disabled={{ after: today }}
            className="max-sm:[&_.rdp-months]:flex-col"
          />
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-line-soft pt-3">
            <p className="text-xs text-ink-muted">
              {draft?.from && draft.to
                ? `${format(draft.from, "d MMM yyyy")} – ${format(draft.to, "d MMM yyyy")}`
                : "Pick the first and last day."}
            </p>
            <Button
              size="sm"
              disabled={
                !draft?.from ||
                !draft.to ||
                (draft.to.getTime() - draft.from.getTime()) / 86_400_000 + 1 > MAX_DAYS
              }
              onClick={() => {
                if (!draft?.from || !draft.to) return;
                onChange({ from: iso(draft.from), to: iso(draft.to), preset: "custom" });
                setOpen(false);
              }}
            >
              Apply
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
