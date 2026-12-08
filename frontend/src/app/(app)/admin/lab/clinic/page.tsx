import type { Metadata } from "next";

import { ClinicLab } from "../_lab/clinic";

export const metadata: Metadata = { title: "Lab: clinic settings" };

export default function ClinicLabPage() {
  return <ClinicLab />;
}
