import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Doctor" };

export default function DoctorPage() {
  return (
    <PlaceholderPage
      phase="Doctor area"
      title="Doctor"
      description="Consultations, case taking and prescriptions. Built in a later phase."
    />
  );
}
