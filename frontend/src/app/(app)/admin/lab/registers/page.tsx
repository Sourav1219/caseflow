import type { Metadata } from "next";

import { RegistersLab } from "../_lab/registers";

export const metadata: Metadata = { title: "Lab: complaints and diagnoses" };

export default function RegistersLabPage() {
  return <RegistersLab />;
}
