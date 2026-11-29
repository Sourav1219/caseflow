import type { Metadata } from "next";

import { DoctorQueue } from "@/components/queue/doctor-queue";

export const metadata: Metadata = { title: "My queue" };

export default function Page() {
  return <DoctorQueue />;
}
