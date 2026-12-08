"use client";

/**
 * Lab preview of the redesigned analytics section (dev only, sample data): KPI ledger, clinic
 * calendar, ranked registers, patient dots and doctor rows, laid out as they will sit on the dashboard.
 */
import type { ReactNode } from "react";
import { useState } from "react";

import { ClinicCalendar } from "./parked/clinic-calendar";
import { DateRangePicker } from "@/components/analytics/date-range-picker";
import { DoctorRows } from "@/components/analytics/doctor-rows";
import { KpiLedger } from "@/components/analytics/kpi-ledger";
import { PatientDots } from "@/components/analytics/patient-dots";
import { TopRegister } from "@/components/analytics/top-register";
import type { Range } from "@/lib/analytics/types";
import { cn } from "@/lib/utils";

import { sampleView } from "./fixture";

function Panel({
  title,
  note,
  className,
  children,
}: {
  title: string;
  note?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-line bg-card p-6 shadow-highlight", className)}>
      <h3 className="font-display text-xl text-ink-heading">{title}</h3>
      {note ? <p className="mt-0.5 text-sm text-ink-muted">{note}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function AnalyticsLab({ scope }: { scope: "clinic" | "doctor" }) {
  const [range, setRange] = useState<Range>({ from: "2026-11-01", to: "2026-11-30", preset: 30 });
  const data = sampleView(scope);
  const doctor = scope === "doctor";
  return (
    <section aria-labelledby="analytics-title" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="analytics-title" className="font-display text-3xl text-ink-heading">
            {doctor ? "Your practice" : "Clinic analytics"}
          </h2>
          <p className="text-sm text-ink-muted">
            1 to 30 November 2026{doctor ? ", your own visits only" : ", counts only, no individual records"}
          </p>
        </div>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      <KpiLedger data={data} comparedWith="Changes compare with the previous 30 days, 2 to 31 October." />

      <Panel
        title="Visits by day"
        note="Each square is a day; the deeper the colour, the more completed visits."
      >
        <ClinicCalendar days={data.per_day} openWeekdays={data.open_weekdays} today={data.today} />
      </Panel>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Most common complaints" note="Chief complaints, with the change on last period">
          <TopRegister rows={data.top_complaints} previous={data.previous_complaints} />
        </Panel>
        <Panel title="Most common diagnoses" note="Final and provisional">
          <TopRegister rows={data.top_diagnoses} previous={data.previous_diagnoses} />
        </Panel>
        <Panel
          title="Who we saw"
          note="Patients seen, by age band and gender"
          className="md:col-span-2 xl:col-span-1"
        >
          <PatientDots rows={data.age_gender} />
        </Panel>
      </div>

      {doctor ? null : (
        <Panel title="Doctors" note="Completed visits in this period">
          <DoctorRows rows={data.per_doctor} slot={data.slot_minutes} />
        </Panel>
      )}
    </section>
  );
}
