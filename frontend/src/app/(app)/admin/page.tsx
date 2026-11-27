import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <PlaceholderPage
      phase="Admin area"
      title="Admin"
      description="Staff, clinic settings, analytics and the audit log. Built in a later phase."
    />
  );
}
