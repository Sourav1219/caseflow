import type { Metadata } from "next";

import { DashboardHome } from "@/components/app/dashboard-home";

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminPage() {
  return <DashboardHome />;
}
