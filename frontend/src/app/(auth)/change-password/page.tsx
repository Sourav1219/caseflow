import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Change password" };

export default function ChangePasswordPage() {
  return (
    <PlaceholderPage
      phase="Auth"
      title="Change password"
      description="Shown when must_change_password is set. Built in the next phase."
    />
  );
}
