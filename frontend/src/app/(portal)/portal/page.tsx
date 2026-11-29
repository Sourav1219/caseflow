import type { Metadata } from "next";

import { DashboardHome } from "@/components/app/dashboard-home";

export const metadata: Metadata = { title: "My records" };

export default function PortalPage() {
  return <DashboardHome />;
}
