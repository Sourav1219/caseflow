import type { Metadata } from "next";

import { StaffLab } from "../_lab/staff";

export const metadata: Metadata = { title: "Lab: staff" };

export default function StaffLabPage() {
  return <StaffLab />;
}
