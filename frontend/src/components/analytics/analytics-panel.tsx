"use client";

/**
 * Analytics for the admin (the whole clinic) and doctors (their own numbers): a period picker, the KPI
 * ledger (each figure against the previous period of the same length), the visits dial, the most
 * common complaints joined to the diagnoses they led to (ComplaintBridge), who was seen as patient dots, and (admin only)
 * the doctors' rows. Aggregates only (Django never sends a single patient's record here). Skeletons
 * while loading, a retry on errors, and a calm empty state when no visit was completed in the period.
 * Design notes and the alternatives tried: docs/design/README.md.
 */
import { format, parseISO } from "date-fns";
import { BarChart3Icon, RefreshCwIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { presetRange, useOverview, type Range } from "@/lib/analytics/types";
import { clinicToday } from "@/lib/patients/format";
import { cn } from "@/lib/utils";

import { DateRangePicker } from "./date-range-picker";
import { ComplaintBridge } from "./complaint-bridge";
import { DoctorRows } from "./doctor-rows";
import { KpiLedger } from "./kpi-ledger";
import { PatientDots } from "./patient-dots";
import { toAnalyticsView, weeklyBuckets } from "./view";
import { VisitFacts } from "./visit-facts";
import { VisitsRadial } from "./visits-radial";

/** Longer periods are drawn one spoke per week. */
const DAILY_LIMIT = 92;

/** "1 to 30 Nov", "28 Oct to 3 Nov", "1 Dec 2025 to 30 Nov 2026". */
function rangeLabel(from: string, to: string) {
  const start = parseISO(from);
  const end = parseISO(to);
  if (start.getFullYear() !== end.getFullYear())
    return `${format(start, "d MMM yyyy")} to ${format(end, "d MMM yyyy")}`;
  if (start.getMonth() !== end.getMonth()) return `${format(start, "d MMM")} to ${format(end, "d MMM")}`;
  return `${format(start, "d")} to ${format(end, "d MMM")}`;
}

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

function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading analytics">
      <Skeleton className="h-44 rounded-lg" />
      <Skeleton className="h-[30rem] rounded-lg" />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
      </div>
    </div>
  );
}

function Loaded({
  data: overview,
  fetching,
}: {
  data: NonNullable<ReturnType<typeof useOverview>["data"]>;
  fetching: boolean;
}) {
  const data = toAnalyticsView(overview, clinicToday());
  const doctor = data.scope === "doctor";
  const days = data.per_day.length;
  const previousDays =
    (parseISO(overview.previous_range.to).getTime() - parseISO(overview.previous_range.from).getTime()) /
      86_400_000 +
    1;
  const weekly = days > DAILY_LIMIT;
  return (
    <div className={cn("space-y-5", fetching && "opacity-70 transition-opacity")} aria-busy={fetching}>
      <KpiLedger
        data={data}
        comparedWith={`Changes compare with the previous ${previousDays} day${previousDays === 1 ? "" : "s"}, ${rangeLabel(overview.previous_range.from, overview.previous_range.to)}.`}
      />
      {data.totals.visits === 0 ? (
        <Empty className="rounded-lg border border-line bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart3Icon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>No completed visits in this period</EmptyTitle>
            <EmptyDescription>Pick a longer period to see who was seen and why.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <Panel
            title={weekly ? "Visits by week" : "Visits by day"}
            note={
              weekly
                ? "Each spoke is a week, running clockwise from the top."
                : "Each spoke is a day, running clockwise from the top; each dot is one completed visit, for a new problem or a follow-up."
            }
          >
            <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_16rem]">
              <VisitsRadial
                key={`${data.range.from}-${data.range.to}`}
                days={weekly ? weeklyBuckets(data.per_day) : data.per_day}
                unit={weekly ? "week" : "day"}
                openWeekdays={data.open_weekdays}
                today={data.today}
                label={rangeLabel(data.range.from, data.range.to)}
              />
              <div className="space-y-6">
                <VisitFacts days={data.per_day} openWeekdays={data.open_weekdays} />
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-pill bg-chart-1" /> New visit
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-pill bg-chart-2" /> Follow-up
                  </span>
                  {weekly ? null : <span>Dashed ticks are days the clinic was closed.</span>}
                </p>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <Panel
              title="Why they came, and what we found"
              note="Chief complaints linked to the diagnoses recorded on the same visits"
              className="xl:col-span-2"
            >
              <ComplaintBridge
                links={data.complaint_links}
                complaints={data.top_complaints}
                diagnoses={data.top_diagnoses}
                previousComplaints={data.previous_complaints}
                previousDiagnoses={data.previous_diagnoses}
              />
            </Panel>
            <Panel title="Who we saw" note="Patients seen, by age band and gender">
              <PatientDots rows={data.age_gender} />
            </Panel>
          </div>

          {doctor ? null : (
            <Panel title="Doctors" note="Completed visits in this period">
              <DoctorRows rows={data.per_doctor} slot={data.slot_minutes} />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

export function AnalyticsPanel() {
  const [range, setRange] = useState<Range>(() => presetRange(30));
  const query = useOverview(range);
  const data = query.data;
  const doctor = data?.scope === "doctor";

  return (
    <section aria-labelledby="analytics-title" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="analytics-title" className="font-display text-3xl text-ink-heading">
            {doctor ? "Your practice" : "Clinic analytics"}
          </h2>
          <p className="text-sm text-ink-muted">
            {data ? `${rangeLabel(data.range.from, data.range.to)}, ` : ""}
            {doctor ? "your own visits and appointments only" : "counts only, no individual records"}
          </p>
        </div>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      {query.isError ? (
        <Empty className="rounded-lg border border-line bg-card">
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load the numbers</EmptyTitle>
            <EmptyDescription>{query.error.detail}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void query.refetch()}>
              <RefreshCwIcon /> Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <Loaded data={data} fetching={query.isFetching} />
      )}
    </section>
  );
}
