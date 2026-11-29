import type { Metadata } from "next";

import { DraftsList } from "@/components/visits/drafts-list";

export const metadata: Metadata = { title: "Drafts" };

export default function DraftsPage() {
  return <DraftsList />;
}
