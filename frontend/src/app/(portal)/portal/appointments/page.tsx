import type { Metadata } from "next";

import { PortalAppointments } from "@/components/portal/portal-appointments";

export const metadata: Metadata = { title: "My appointments" };

export default function Page() {
  return <PortalAppointments />;
}
