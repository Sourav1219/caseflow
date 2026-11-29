import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { VisitWizard } from "@/components/visits/visit-wizard";

export const metadata: Metadata = { title: "Case" };

/** Reads the URL inside Suspense (Next 16: params/searchParams must not block the shell). */
async function VisitScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const visitId = Number(id);
  if (!Number.isInteger(visitId) || visitId <= 0) notFound();
  return <VisitWizard id={visitId} />;
}

/** The case-taking wizard for one visit (doctors only; the doctor layout's RoleGate checks). */
export default function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-7xl rounded-lg" />}>
      <VisitScreen params={params} />
    </Suspense>
  );
}
