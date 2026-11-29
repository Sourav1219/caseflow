import type { Metadata } from "next";

import { DashboardHome } from "@/components/app/dashboard-home";

export const metadata: Metadata = { title: "Doctor dashboard" };

export default function DoctorPage() {
  return <DashboardHome />;
}
