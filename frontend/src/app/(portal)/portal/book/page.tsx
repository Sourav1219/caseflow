import type { Metadata } from "next";

import { BookAppointment } from "@/components/portal/book-appointment";

export const metadata: Metadata = { title: "Book an appointment" };

export default function Page() {
  return <BookAppointment />;
}
