import type { Metadata } from "next";

import { PatientRoute } from "@/components/patients/patient-route";

export const metadata: Metadata = { title: "Patient" };

export default function ReceptionPatientPage({ params }: { params: Promise<{ id: string }> }) {
  return <PatientRoute params={params} view="profile" />;
}
