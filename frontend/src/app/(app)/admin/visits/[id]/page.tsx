import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { VisitRecord } from "@/components/visits/visit-record";

export const metadata: Metadata = { title: "Visit" };

async function Screen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return <VisitRecord id={Number(id)} />;
}

/** Read-only visit record for admins (doctors see the same record at /doctor/visits/[id]). */
export default function AdminVisitPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-4xl rounded-lg" />}>
      <Screen params={params} />
    </Suspense>
  );
}
