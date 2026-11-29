import type { Metadata } from "next";

import { PatientRoute } from "@/components/patients/patient-route";

export const metadata: Metadata = { title: "Edit patient" };

export default function ReceptionEditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  return <PatientRoute params={params} view="edit" />;
}
