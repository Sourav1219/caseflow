"use client";

/**
 * Booking for patients, one question at a time: doctor → day (only days the doctor works) → time
 * (free slots, fading in one after another) → reason → "Request sent". The clinic confirms it.
 */
import { useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ArrowLeftIcon, CalendarCheckIcon, StethoscopeIcon } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import { useSlots } from "@/components/appointments/use-booking";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, isApiError } from "@/lib/api";
import {
  addDays,
  dayLabel,
  hhmm,
  WEEKDAYS,
  type PortalAppointment,
  type PortalDoctor,
} from "@/lib/appointments/booking";
import { clinicToday } from "@/lib/patients/format";
import { cn } from "@/lib/utils";

import { PortalPage } from "./portal-page";
import { usePortalDoctors } from "./use-portal";

const BOOKING_WINDOW_DAYS = 60;
const STEPS = ["Doctor", "Day", "Time", "Reason"];

export function BookAppointment() {
  const queryClient = useQueryClient();
  const doctors = usePortalDoctors();
  const [doctor, setDoctor] = useState<PortalDoctor | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<PortalAppointment | null>(null);
  const step = !doctor ? 0 : !date ? 1 : !time ? 2 : 3;

  const send = async () => {
    if (!doctor || !date || !time) return;
    setBusy(true);
    setError("");
    try {
      const created = await api.post<PortalAppointment>("/api/portal/appointments/", {
        doctor: doctor.id,
        date,
        start_time: time,
        reason: reason.trim(),
      });
      void queryClient.invalidateQueries({ queryKey: ["portal", "appointments"] });
      setSent(created);
    } catch (failure) {
      if (isApiError(failure) && failure.fieldError("start_time")) {
        setTime(null); // someone took it: back to the times, freshly loaded
        void queryClient.invalidateQueries({ queryKey: ["slots"] });
      }
      setError(
        isApiError(failure)
          ? (failure.fieldError("start_time") ?? failure.fieldError("date") ?? failure.detail)
          : "The request couldn't be sent.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <PortalPage title="Request sent">
        <div
          role="status"
          className="space-y-4 rounded-lg border border-line bg-card p-8 text-center shadow-highlight"
        >
          <CalendarCheckIcon aria-hidden className="mx-auto size-12 text-status-active-text" />
          <p className="font-display text-2xl text-ink-heading">The clinic will confirm your appointment</p>
          <p className="text-ink-body">
            {sent.doctor_name}, {dayLabel(sent.date, "EEEE d MMMM")} at {hhmm(sent.start_time)}. You&apos;ll
            see it change to &ldquo;Confirmed&rdquo; under My appointments.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/portal/appointments">My appointments</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/portal">Home</Link>
            </Button>
          </div>
        </div>
      </PortalPage>
    );

  const back = () => (time ? setTime(null) : date ? setDate(null) : setDoctor(null));

  return (
    <MotionConfig reducedMotion="user">
      <PortalPage
        title="Book an appointment"
        intro="Choose a doctor, a day and a time. The clinic confirms it."
      >
        <ol aria-label="Steps" className="flex gap-1.5">
          {STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={index === step ? "step" : undefined}
              className={cn(
                "flex-1 rounded-pill px-2 py-1.5 text-center text-xs",
                index < step && "bg-accent-soft text-accent-text",
                index === step && "bg-subtle font-medium text-ink-heading",
                index > step && "text-ink-muted",
              )}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        {step > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-body">
            <Button size="sm" variant="ghost" onClick={back}>
              <ArrowLeftIcon /> Back
            </Button>
            <span>
              {doctor?.full_name}
              {date ? ` · ${dayLabel(date, "EEE d MMM")}` : ""}
              {time ? ` · ${hhmm(time)}` : ""}
            </span>
          </div>
        ) : null}

        {step === 0 ? (
          doctors.isPending ? (
            <Skeleton className="h-32 rounded-lg" />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {doctors.data?.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setDoctor(d)}
                    className="flex w-full items-start gap-3 rounded-lg border border-line bg-card p-4 text-left shadow-highlight outline-none hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text">
                      <StethoscopeIcon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-xl text-ink-heading">{d.full_name}</span>
                      <span className="block text-sm text-ink-muted">
                        {[d.qualification, d.specialization].filter(Boolean).join(" · ")}
                      </span>
                      <span className="mt-1 block text-xs text-ink-muted">
                        {d.working_days.length
                          ? d.working_days.map((w) => WEEKDAYS[w].slice(0, 3)).join(", ")
                          : "Not taking bookings"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : step === 1 && doctor ? (
          <DayPicker doctor={doctor} onPick={setDate} />
        ) : step === 2 && doctor && date ? (
          <TimePicker doctor={doctor} date={date} onPick={setTime} />
        ) : (
          <div className="space-y-4 rounded-lg border border-line bg-card p-5 shadow-highlight">
            <div className="space-y-1.5">
              <Label htmlFor="booking-reason">What is it about? (optional)</Label>
              <Textarea
                id="booking-reason"
                rows={3}
                maxLength={500}
                placeholder="e.g. Fever for two days, or a follow-up of my last visit"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-status-urgent-text">
                {error}
              </p>
            ) : null}
            <Button className="w-full sm:w-auto" size="lg" loading={busy} onClick={send}>
              Send request
            </Button>
          </div>
        )}
        {step < 3 && error ? (
          <p role="alert" className="text-sm text-status-urgent-text">
            {error}
          </p>
        ) : null}
      </PortalPage>
    </MotionConfig>
  );
}

function DayPicker({ doctor, onPick }: { doctor: PortalDoctor; onPick: (date: string) => void }) {
  const today = clinicToday();
  const first = parseISO(today);
  const last = parseISO(addDays(today, BOOKING_WINDOW_DAYS));
  return (
    <div className="w-fit rounded-lg border border-line bg-card p-3 shadow-highlight">
      <Calendar
        mode="single"
        startMonth={first}
        endMonth={last}
        disabled={[
          { before: first },
          { after: last },
          (day: Date) => !doctor.working_days.includes((day.getDay() + 6) % 7),
        ]}
        onSelect={(day) => day && onPick(format(day, "yyyy-MM-dd"))}
        className="bg-transparent [--cell-size:--spacing(10)]"
      />
      <p className="px-2 pb-1 text-xs text-ink-muted">Days the doctor doesn&apos;t work are greyed out.</p>
    </div>
  );
}

function TimePicker({
  doctor,
  date,
  onPick,
}: {
  doctor: PortalDoctor;
  date: string;
  onPick: (time: string) => void;
}) {
  const slots = useSlots(doctor.id, date, "/api/portal/slots/");
  if (slots.isPending) return <Skeleton className="h-32 rounded-lg" />;
  if (slots.isError) return <p className="text-sm text-status-urgent-text">{slots.error.detail}</p>;
  if (!slots.data.length)
    return (
      <p className="rounded-lg border border-line bg-card p-6 text-sm text-ink-muted">
        No free times left that day. Go back and try another day.
      </p>
    );
  return (
    <ul aria-label="Free times" className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
      {slots.data.map((slot, index) => (
        <motion.li
          key={slot.start_time}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.3), ease: [0.16, 1, 0.3, 1] }}
        >
          <button
            type="button"
            onClick={() => onPick(slot.start_time)}
            className="h-11 w-full rounded-md border border-line-strong bg-card font-mono text-sm text-ink-heading outline-none hover:border-accent-text hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            {hhmm(slot.start_time)}
          </button>
        </motion.li>
      ))}
    </ul>
  );
}
