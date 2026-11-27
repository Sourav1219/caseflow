import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionPage() {
  return (
    <PlaceholderPage
      phase="Reception area"
      title="Reception"
      description="Patients, appointments, queue and vitals. Built in a later phase."
    />
  );
}
