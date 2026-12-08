import type { Metadata } from "next";

import { AppointmentsBoard } from "@/components/appointments/appointments-board";

export const metadata: Metadata = { title: "Appointments" };

/** The admin runs the clinic's diary too (audit L01). Django leaves out each booking's reason and visit
 * for the admin, so the board shows times, patients and statuses only. */
export default function Page() {
  return <AppointmentsBoard />;
}
