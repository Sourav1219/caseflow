/**
 * The patients page for every staff role. Reads ?q= inside Suspense (Next 16: URL data must not
 * block the instant shell) and starts the list with that search.
 */
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { PatientsList } from "./patients-list";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ListWithQuery({ searchParams }: { searchParams: SearchParams }) {
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  return <PatientsList key={search} initialSearch={search} />;
}

export function PatientsListRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-lg" />}>
      <ListWithQuery searchParams={searchParams} />
    </Suspense>
  );
}
