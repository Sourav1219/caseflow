import type { Metadata } from "next";

import { AppointmentsBoard } from "@/components/appointments/appointments-board";

export const metadata: Metadata = { title: "Appointments" };

export default function Page() {
  return <AppointmentsBoard />;
}
