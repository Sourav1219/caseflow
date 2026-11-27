import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <PlaceholderPage
      phase="About"
      title="About CaseFlow"
      description="A college project: patient case taking, visits, prescriptions, appointments and a patient portal."
    />
  );
}
