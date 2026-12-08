import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AnalyticsLab } from "./analytics-lab";

export const metadata: Metadata = { title: "Lab: analytics" };

async function LabAtRequestTime({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await connection(); // render per request (the date picker reads the current date)
  const { scope } = await searchParams;
  return <AnalyticsLab scope={scope === "doctor" ? "doctor" : "clinic"} />;
}

/** Dev-only preview of the analytics redesign with sample data (?scope=doctor for a doctor's view). */
export default function AnalyticsLabPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="min-h-dvh bg-paper px-6 py-8 md:px-12">
      <div className="mx-auto max-w-[69rem]">
        <Suspense fallback={<p className="text-sm text-ink-muted">Loading lab…</p>}>
          <LabAtRequestTime searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
