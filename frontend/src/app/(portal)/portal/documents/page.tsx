import type { Metadata } from "next";

import { PortalDocuments } from "@/components/portal/portal-documents";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return <PortalDocuments />;
}
