import type { Metadata } from "next";

import { PatientsLab } from "../_lab/patients";

export const metadata: Metadata = { title: "Lab: patients" };

export default function PatientsLabPage() {
  return <PatientsLab />;
}
