import type { Metadata } from "next";

import { PatientsList } from "@/components/patients/patients-list";

export const metadata: Metadata = { title: "Patients" };

export default function ReceptionPatientsPage() {
  return <PatientsList />;
}
