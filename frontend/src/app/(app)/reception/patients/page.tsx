import type { Metadata } from "next";

import { PatientsListRoute } from "@/components/patients/patients-list-route";

export const metadata: Metadata = { title: "Patients" };

export default function ReceptionPatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PatientsListRoute searchParams={searchParams} />;
}
