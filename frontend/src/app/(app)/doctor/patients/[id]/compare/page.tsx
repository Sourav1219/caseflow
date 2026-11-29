import type { Metadata } from "next";

import { CompareRoute } from "@/components/visits/compare-route";

export const metadata: Metadata = { title: "Compare visits" };

export default function ComparePage({ params }: { params: Promise<{ id: string }> }) {
  return <CompareRoute params={params} />;
}
