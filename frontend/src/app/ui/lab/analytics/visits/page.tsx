import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { VisitFacts } from "@/components/analytics/visit-facts";
import { VisitsCapsules } from "../parked/visits-capsules";
import { VisitsPulse } from "../parked/visits-pulse";
import { weeklyBuckets } from "@/components/analytics/view";
import { VisitsRadial } from "@/components/analytics/visits-radial";

import { sampleView } from "../fixture";

export const metadata: Metadata = { title: "Lab: visits by day" };

function Option({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} className="space-y-3">
      <h2 className="font-display text-2xl text-ink-heading">{title}</h2>
      <section className="rounded-lg border border-line bg-card p-6 shadow-highlight">
        <h3 className="font-display text-xl text-ink-heading">Visits by day</h3>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  );
}

/** Dev-only: three replacements for the "Visits by day" calendar, with sample data. */
export default function VisitsLab() {
  if (process.env.NODE_ENV === "production") notFound();
  const data = sampleView("clinic");
  const props = { days: data.per_day, openWeekdays: data.open_weekdays, today: data.today };
  return (
    <main className="min-h-dvh bg-paper px-6 py-8 md:px-12">
      <div className="mx-auto max-w-[69rem] space-y-12">
        <Option id="option-1" title="Option 1: Capsule stacks">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_14rem]">
            <VisitsCapsules {...props} />
            <VisitFacts
              days={data.per_day}
              openWeekdays={data.open_weekdays}
              className="border-line xl:border-l xl:pl-8"
            />
          </div>
        </Option>
        <Option id="option-2" title="Option 2: Radial month">
          <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_16rem]">
            <VisitsRadial {...props} label="1 to 30 Nov" />
            <div className="space-y-6">
              <VisitFacts days={data.per_day} openWeekdays={data.open_weekdays} />
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-pill bg-chart-1" /> First visit
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-pill bg-chart-2" /> Follow-up
                </span>
                <span>Days run clockwise from the top; dashed ticks are closed days.</span>
              </p>
            </div>
          </div>
        </Option>
        <Option id="option-3" title="Option 3: Heartbeat strip">
          <VisitsPulse {...props} />
          <VisitFacts
            days={data.per_day}
            openWeekdays={data.open_weekdays}
            className="mt-6 border-t border-line pt-5 sm:grid-cols-3"
          />
        </Option>
        <div id="lengths" className="space-y-3">
          <h2 className="font-display text-2xl text-ink-heading">Radial month at other lengths</h2>
          <section className="grid gap-6 rounded-lg border border-line bg-card p-6 shadow-highlight md:grid-cols-3">
            {[7, 90, 365].map((length) => {
              const view = sampleView("clinic", length);
              const weekly = length > 92;
              return (
                <div key={length}>
                  <p className="mb-2 text-sm text-ink-muted">
                    {length} days{weekly ? ", one spoke per week" : ""}
                  </p>
                  <VisitsRadial
                    days={weekly ? weeklyBuckets(view.per_day) : view.per_day}
                    unit={weekly ? "week" : "day"}
                    openWeekdays={view.open_weekdays}
                    today={view.today}
                    label={`${length} days`}
                  />
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </main>
  );
}
