import type { Metadata } from "next";

import { StatusScreen } from "@/components/app/status-screen";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <StatusScreen
      code="403"
      title="This page isn't yours"
      message="Your account's role doesn't have access to it."
    />
  );
}
