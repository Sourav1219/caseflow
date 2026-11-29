import type { Metadata } from "next";

import { PortalPrescriptions } from "@/components/portal/portal-prescriptions";

export const metadata: Metadata = { title: "Prescriptions" };

export default function Page() {
  return <PortalPrescriptions />;
}
