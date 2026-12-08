import type { Metadata } from "next";

import { ActivityLab } from "../_lab/activity";

export const metadata: Metadata = { title: "Lab: recent activity" };

export default function ActivityLabPage() {
  return <ActivityLab />;
}
