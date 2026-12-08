"use client";

/**
 * A doctor's weekly working hours: one row per weekday with any number of shifts (e.g. a morning and
 * an evening clinic). Booking slots are cut from these. "Copy Monday to weekdays" fills Tuesday to
 * Friday with Monday's shifts. Lives inside the staff form (field `schedules`).
 */
import { CopyIcon, PlusIcon, XIcon } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WEEKDAYS } from "@/lib/appointments/booking";
import type { StaffFormValues } from "@/lib/staff/types";

export function ScheduleEditor() {
  const { control, register, formState, getValues } = useFormContext<StaffFormValues>();
  const shifts = useFieldArray({ control, name: "schedules" });
  const errors = formState.errors.schedules;

  const copyMonday = () => {
    const monday = getValues("schedules").filter((shift) => shift.weekday === 0);
    const kept = getValues("schedules").filter((shift) => shift.weekday === 0 || shift.weekday > 4);
    shifts.replace([
      ...kept,
      ...[1, 2, 3, 4].flatMap((weekday) => monday.map((shift) => ({ ...shift, weekday }))),
    ]);
  };

  return (
    <fieldset className="space-y-3 rounded-md border border-line p-4">
      <legend className="px-1 text-sm font-medium text-ink-heading">Weekly schedule</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">Appointment slots are made from these hours.</p>
        <Button type="button" size="xs" variant="ghost" onClick={copyMonday}>
          <CopyIcon /> Copy Monday to weekdays
        </Button>
      </div>
      <ul className="divide-y divide-line-soft">
        {WEEKDAYS.map((day, weekday) => {
          const rows = shifts.fields
            .map((field, index) => ({ field, index }))
            .filter(({ field }) => field.weekday === weekday);
          return (
            <li key={day} className="grid gap-2 py-2.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-start">
              <span className="pt-2 text-sm font-medium text-ink-heading">{day}</span>
              <div className="space-y-2">
                {rows.length === 0 ? <p className="pt-2 text-sm text-ink-muted">Not working</p> : null}
                {rows.map(({ field, index }) => {
                  const error = errors?.[index]?.start_time?.message ?? errors?.[index]?.end_time?.message;
                  return (
                    <div key={field.id}>
                      <div className="flex items-center gap-2">
                        <Input
                          type="time"
                          step={300}
                          aria-label={`${day} shift ${rows.findIndex((row) => row.index === index) + 1} start`}
                          aria-invalid={Boolean(error)}
                          className="h-9 w-32 font-mono"
                          {...register(`schedules.${index}.start_time`)}
                        />
                        <span aria-hidden className="text-ink-muted">
                          –
                        </span>
                        <Input
                          type="time"
                          step={300}
                          aria-label={`${day} shift ${rows.findIndex((row) => row.index === index) + 1} end`}
                          aria-invalid={Boolean(error)}
                          className="h-9 w-32 font-mono"
                          {...register(`schedules.${index}.end_time`)}
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove ${day} shift`}
                          onClick={() => shifts.remove(index)}
                        >
                          <XIcon />
                        </Button>
                      </div>
                      {error ? (
                        <p role="alert" className="mt-1 text-xs text-status-urgent-text">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    const last = rows[rows.length - 1]?.field;
                    shifts.append(
                      last
                        ? {
                            weekday,
                            start_time: last.end_time,
                            end_time: last.end_time < "20:00" ? "20:00" : "23:00",
                          }
                        : { weekday, start_time: "09:00", end_time: "13:00" },
                    );
                  }}
                >
                  <PlusIcon /> Add shift
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
