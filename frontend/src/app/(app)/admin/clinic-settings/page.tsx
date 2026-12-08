import type { Metadata } from "next";

import { ClinicSettingsPage } from "@/components/admin/clinic-settings";

export const metadata: Metadata = { title: "Clinic settings" };

export default function AdminClinicSettingsPage() {
  return <ClinicSettingsPage />;
}
