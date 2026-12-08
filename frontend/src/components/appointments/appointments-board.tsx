"use client";

/**
 * Appointments: a day view with a column per doctor and a row per slot, and a week view. The front
 * desk sees every doctor; a doctor sees only their own diary (Django returns only their bookings, see
 * apps/cases/care.py, and refuses bookings with a colleague). Click an empty slot to book it, a booking to see it and move it on.
 * Portal requests waiting for the clinic are listed first ("To confirm").
 * Walk-ins don't hold a slot, so they appear on the queue board rather than here.
 */
import { useQueries } from "@tanstack/react-query";
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, InboxIcon, PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import {
  addDays,
  dayLabel,
  hhmm,
  minutesOf,
  mondayOf,
  STATUS_LABEL,
  STATUS_VARIANT,
  timeOf,
  weekdayOf,
  type Appointment,
  type Doctor,
  type Slot,
} from "@/lib/appointments/booking";
import { clinicToday } from "@/lib/patients/format";
import type { ClinicSettings } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

import { AppointmentDialog } from "./appointment-dialog";
import { BookingDialog, type SlotChoice } from "./booking-dialog";
import { useAppointments, useClinic, useDoctors, useMoveAppointment, useRequested } from "./use-booking";

type View = "day" | "week";

const holdsSlot = (a: Appointment) => a.status !== "CANCELLED" && a.source !== "WALK_IN";

export function AppointmentsBoard() {
  const today = clinicToday();
  const [date, setDate] = useState(today);
  const [view, setView] = useState<View>("day");
  const [booking, setBooking] = useState<SlotChoice | null>(null);
  const [opened, setOpened] = useState<Appointment | null>(null);
  const { user, role } = useAuth();
  const own = role === "DOCTOR";
  const doctors = useDoctors();
  const shown = own ? doctors.data?.filter((doctor) => doctor.id === user.id) : doctors.data;
  const clinic = useClinic();
  const from = view === "day" ? date : mondayOf(date);
  const to = view === "day" ? date : addDays(from, 6);
  const appointments = useAppointments(from, to);

  const step = view === "day" ? 1 : 7;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="View"
          className="inline-flex rounded-pill border border-line bg-card p-1"
        >
          {(["day", "week"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={cn(
                "h-8 rounded-pill px-4 text-sm font-medium capitalize transition-colors",
                view === option
                  ? "bg-subtle text-ink-heading shadow-highlight"
                  : "text-ink-muted hover:text-ink-heading",
              )}
            >
              {option}
            </button>
          ))}
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Previous ${view}`}
          onClick={() => setDate(addDays(date, -step))}
        >
          <ChevronLeftIcon />
        </Button>
        <Button size="sm" variant="outline" onClick={() => setDate(today)} disabled={date === today}>
          Today
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Next ${view}`}
          onClick={() => setDate(addDays(date, step))}
        >
          <ChevronRightIcon />
        </Button>
        <Input
          type="date"
          aria-label="Go to date"
          value={date}
          onChange={(event) => event.target.value && setDate(event.target.value)}
          className="h-9 w-40 font-mono"
        />
        <h2 className="w-full font-display text-2xl text-ink-heading sm:ml-auto sm:w-auto">
          {view === "day"
            ? dayLabel(date, "EEEE d MMMM")
            : `${dayLabel(from, "d MMM")} – ${dayLabel(to, "d MMM")}`}
        </h2>
      </div>

      <ToConfirm today={today} onOpen={setOpened} />

      {doctors.isPending || clinic.isPending || appointments.isPending ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : doctors.isError || clinic.isError || appointments.isError || !shown ? (
        <p className="text-sm text-status-urgent-text">The appointments couldn&apos;t be loaded.</p>
      ) : view === "day" ? (
        <DayView
          date={date}
          today={today}
          doctors={shown}
          own={own}
          clinic={clinic.data}
          appointments={appointments.data.filter(holdsSlot)}
          walkIns={appointments.data.filter((a) => a.source === "WALK_IN" && a.status !== "CANCELLED").length}
          onBook={setBooking}
          onOpen={setOpened}
        />
      ) : (
        <WeekView
          from={from}
          clinic={clinic.data}
          appointments={appointments.data.filter((a) => a.status !== "CANCELLED")}
          onDay={(day) => (setDate(day), setView("day"))}
          onOpen={setOpened}
        />
      )}

      <BookingDialog slot={booking} onClose={() => setBooking(null)} />
      <AppointmentDialog appointment={opened} onClose={() => setOpened(null)} />
    </div>
  );
}

function ToConfirm({ today, onOpen }: { today: string; onOpen: (a: Appointment) => void }) {
  const requested = useRequested(today);
  const move = useMoveAppointment();
  const rows = requested.data ?? [];
  if (!rows.length) return null;
  return (
    <section
      aria-labelledby="to-confirm"
      className="rounded-lg border border-status-waiting-text/30 bg-status-waiting-bg p-4"
    >
      <h3
        id="to-confirm"
        className="mb-3 flex items-center gap-2 text-sm font-medium text-status-waiting-text"
      >
        <InboxIcon aria-hidden className="size-4" /> To confirm · {rows.length} from the patient portal
      </h3>
      <ul className="grid gap-2 md:grid-cols-2">
        {rows.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-md border border-line bg-card px-3 py-2">
            <button type="button" onClick={() => onOpen(a)} className="min-w-0 flex-1 text-left outline-none">
              <span className="block truncate font-medium text-ink-heading">{a.patient_name}</span>
              <span className="block truncate text-xs text-ink-muted">
                {dayLabel(a.date)} · {hhmm(a.start_time)} · {a.doctor_name}
                {a.reason ? ` · ${a.reason}` : ""}
              </span>
            </button>
            <Button
              size="sm"
              loading={move.isPending && move.variables?.id === a.id}
              onClick={() => move.mutate({ id: a.id, to: "CONFIRMED" })}
            >
              Confirm
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DayView({
  date,
  today,
  doctors,
  own,
  clinic,
  appointments,
  walkIns,
  onBook,
  onOpen,
}: {
  date: string;
  today: string;
  doctors: Doctor[];
  own: boolean;
  clinic: ClinicSettings;
  appointments: Appointment[];
  walkIns: number;
  onBook: (slot: SlotChoice) => void;
  onOpen: (a: Appointment) => void;
}) {
  const length = clinic.slot_minutes ?? 15;
  const weekday = weekdayOf(date);
  const free = useQueries({
    queries: doctors.map((doctor) => ({
      queryKey: ["slots", "/api/appointments/slots/", doctor.id, date],
      enabled: date >= today,
      queryFn: () => api.get<Slot[]>("/api/appointments/slots/", { params: { doctor: doctor.id, date } }),
    })),
  });

  const rows = useMemo(() => {
    const open = minutesOf(clinic.open_time ?? "09:00");
    const close = minutesOf(clinic.close_time ?? "20:00");
    const all: number[] = [];
    for (let m = open; m + length <= close; m += length) all.push(m);
    return all;
  }, [clinic.open_time, clinic.close_time, length]);

  const onDuty = (doctor: Doctor, minute: number) =>
    doctor.schedules.some(
      (shift) =>
        shift.weekday === weekday &&
        minutesOf(shift.start_time) <= minute &&
        minute + length <= minutesOf(shift.end_time),
    );
  const bookingAt = (doctor: Doctor, minute: number) =>
    appointments.find(
      (a) =>
        a.doctor === doctor.id &&
        minutesOf(a.start_time) >= minute &&
        minutesOf(a.start_time) < minute + length,
    );
  const visible = rows.filter((minute) => doctors.some((d) => onDuty(d, minute) || bookingAt(d, minute)));

  if (!visible.length)
    return (
      <p className="rounded-lg border border-line bg-card p-8 text-center text-sm text-ink-muted">
        {own
          ? `You don't have hours on ${dayLabel(date, "EEEE")}s.`
          : `No doctor works on ${dayLabel(date, "EEEE")}s.`}
      </p>
    );

  const columns = { gridTemplateColumns: `4.5rem repeat(${doctors.length}, minmax(11rem, 1fr))` };
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-line bg-card shadow-highlight">
        <div
          role="grid"
          aria-label={`Appointments on ${dayLabel(date, "EEEE d MMMM")}`}
          className="min-w-max"
        >
          <div role="row" className="sticky top-0 z-10 grid border-b border-line bg-card" style={columns}>
            <span role="columnheader" className="px-3 py-2 text-xs text-ink-muted">
              Time
            </span>
            {doctors.map((doctor) => (
              <span
                role="columnheader"
                key={doctor.id}
                className="truncate px-3 py-2 text-sm font-medium text-ink-heading"
              >
                Dr. {doctor.full_name}
              </span>
            ))}
          </div>
          {visible.map((minute) => (
            <div
              role="row"
              key={minute}
              className="grid border-b border-line-soft last:border-b-0"
              style={columns}
            >
              <span role="rowheader" className="px-3 py-1.5 font-mono text-xs text-ink-muted">
                {hhmm(timeOf(minute))}
              </span>
              {doctors.map((doctor, index) => {
                const booked = bookingAt(doctor, minute);
                const start = timeOf(minute);
                const isFree = free[index]?.data?.some((slot) => slot.start_time === start);
                return (
                  <div role="gridcell" key={doctor.id} className="border-l border-line-soft p-1">
                    {booked ? (
                      <button
                        type="button"
                        onClick={() => onOpen(booked)}
                        className="flex w-full items-center gap-2 rounded-sm bg-subtle px-2 py-1 text-left text-xs outline-none hover:bg-mist focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 truncate font-medium text-ink-heading">
                          {booked.patient_name}
                        </span>
                        <Badge
                          variant={STATUS_VARIANT[booked.status ?? "REQUESTED"]}
                          className="h-5 px-2 text-[10px]"
                        >
                          {STATUS_LABEL[booked.status ?? "REQUESTED"]}
                        </Badge>
                      </button>
                    ) : isFree ? (
                      <button
                        type="button"
                        aria-label={`Book Dr. ${doctor.full_name} at ${hhmm(start)}`}
                        onClick={() =>
                          onBook({ doctor: doctor.id, doctorName: `Dr. ${doctor.full_name}`, date, start })
                        }
                        className="group flex h-7 w-full items-center justify-center rounded-sm border border-dashed border-line text-ink-muted outline-none hover:border-line-strong hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <PlusIcon
                          aria-hidden
                          className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                        />
                      </button>
                    ) : (
                      <span
                        aria-label={onDuty(doctor, minute) ? "Not bookable" : "Off duty"}
                        className={cn("block h-7 rounded-sm", !onDuty(doctor, minute) && "bg-subtle/70")}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="text-xs text-ink-muted">
        Dashed cells are free: click one to book. Shaded cells: off duty.
        {walkIns ? ` ${walkIns} walk-in${walkIns === 1 ? "" : "s"} today are on the queue board.` : ""}
      </p>
    </div>
  );
}

function WeekView({
  from,
  clinic,
  appointments,
  onDay,
  onOpen,
}: {
  from: string;
  clinic: ClinicSettings;
  appointments: Appointment[];
  onDay: (date: string) => void;
  onOpen: (a: Appointment) => void;
}) {
  const open = Array.isArray(clinic.working_days) ? (clinic.working_days as number[]) : [0, 1, 2, 3, 4, 5];
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((day) =>
    open.includes(weekdayOf(day)),
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {days.map((day) => {
        const rows = appointments
          .filter((a) => a.date === day)
          .sort((a, b) => a.start_time.localeCompare(b.start_time));
        return (
          <section
            key={day}
            className="flex min-h-40 flex-col rounded-lg border border-line bg-card shadow-highlight"
          >
            <button
              type="button"
              onClick={() => onDay(day)}
              className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-left outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="font-medium text-ink-heading">{dayLabel(day)}</span>
              <span className="flex items-center gap-1 text-xs text-ink-muted">
                <CalendarDaysIcon aria-hidden className="size-3.5" /> {rows.length}
              </span>
            </button>
            <ul className="space-y-1 p-2">
              {rows.length ? (
                rows.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(a)}
                      className="w-full rounded-sm px-2 py-1 text-left text-xs outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="font-mono text-ink-muted">{hhmm(a.start_time)}</span>{" "}
                      <span className="text-ink-heading">{a.patient_name}</span>
                      <span className="block truncate text-[11px] text-ink-muted">
                        {a.doctor_name} · {STATUS_LABEL[a.status ?? "REQUESTED"]}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-2 py-1 text-xs text-ink-muted">No bookings</li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
