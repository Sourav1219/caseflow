import type { Metadata } from "next";

import { NewPatient } from "@/components/patients/new-patient";

export const metadata: Metadata = { title: "New patient" };

export default function ReceptionNewPatientPage() {
  return <NewPatient />;
}
