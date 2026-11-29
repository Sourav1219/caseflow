/** Server side of /patients/[id]/compare: check the id, then render the comparison. */
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { CompareView } from "./compare-view";

async function Screen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return <CompareView patientId={Number(id)} />;
}

export function CompareRoute({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-5xl rounded-lg" />}>
      <Screen params={params} />
    </Suspense>
  );
}
