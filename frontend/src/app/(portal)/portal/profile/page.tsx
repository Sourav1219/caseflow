import type { Metadata } from "next";

import { PortalProfile } from "@/components/portal/portal-profile";

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return <PortalProfile />;
}
