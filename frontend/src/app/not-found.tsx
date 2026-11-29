import type { Metadata } from "next";

import { StatusScreen } from "@/components/app/status-screen";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusScreen
      code="404"
      title="We couldn't find that page"
      message="The address may be wrong, or the page has moved."
    />
  );
}
