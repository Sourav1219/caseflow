import type { Metadata } from "next";

import { PortalVisits } from "@/components/portal/portal-visits";

export const metadata: Metadata = { title: "My visits" };

export default function Page() {
  return <PortalVisits />;
}
