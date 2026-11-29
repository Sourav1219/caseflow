/** Server side of /patients/[id] and /patients/[id]/edit: check the id, then render the screen. */
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/shell-skeleton";

import { EditPatient } from "./edit-patient";
import { PatientProfile } from "./patient-profile";

async function Screen({ params, view }: { params: Promise<{ id: string }>; view: "profile" | "edit" }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return view === "edit" ? <EditPatient id={Number(id)} /> : <PatientProfile id={Number(id)} />;
}

export function PatientRoute(props: { params: Promise<{ id: string }>; view: "profile" | "edit" }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Screen {...props} />
    </Suspense>
  );
}
