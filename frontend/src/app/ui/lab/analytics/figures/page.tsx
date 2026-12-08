import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { sampleView } from "../fixture";
import { InstrumentScales } from "../variants/instrument-scales";
import { PulseMonitor } from "../variants/pulse-monitor";
import { RegisterBook } from "../variants/register-book";

export const metadata: Metadata = { title: "Lab: headline figures" };

const OPTIONS = {
  a: { title: "Option A: Clinic pulse", Component: PulseMonitor },
  b: { title: "Option B: Register book", Component: RegisterBook },
  c: { title: "Option C: Instrument scales", Component: InstrumentScales },
} as const;

type Search = { searchParams: Promise<{ only?: string }> };

/** Dev-only: three design options for the analytics headline figures (?only=a|b|c shows one). */
export default function FiguresLab({ searchParams }: Search) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<p className="p-6 text-sm text-ink-muted">Loading…</p>}>
      <Options searchParams={searchParams} />
    </Suspense>
  );
}

async function Options({ searchParams }: Search) {
  const { only } = await searchParams;
  const data = sampleView("clinic");
  const keys = (Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]).filter((key) => !only || key === only);
  return (
    <main className="min-h-dvh bg-paper px-6 py-8 md:px-12">
      <div className="mx-auto max-w-[69rem] space-y-12">
        {keys.map((key) => {
          const { title, Component } = OPTIONS[key];
          return (
            <div key={key} id={`option-${key}`} className="space-y-3">
              <h2 className="font-display text-2xl text-ink-heading">{title}</h2>
              <Component data={data} />
            </div>
          );
        })}
      </div>
    </main>
  );
}
