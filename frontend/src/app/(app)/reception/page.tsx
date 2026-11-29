import type { Metadata } from "next";

import { DashboardHome } from "@/components/app/dashboard-home";

export const metadata: Metadata = { title: "Reception dashboard" };

export default function ReceptionPage() {
  return <DashboardHome />;
}
