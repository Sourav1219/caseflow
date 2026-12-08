import type { Metadata } from "next";

import { AuditLab } from "../_lab/audit";

export const metadata: Metadata = { title: "Lab: audit log" };

export default function AuditLabPage() {
  return <AuditLab />;
}
