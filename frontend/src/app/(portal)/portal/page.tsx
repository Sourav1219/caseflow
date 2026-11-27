import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Patient portal" };

export default function PortalPage() {
  return (
    <PlaceholderPage
      phase="Portal"
      title="Patient portal"
      description="Your own visits, prescriptions and documents. Built in a later phase."
    />
  );
}
