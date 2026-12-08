import type { Metadata } from "next";

import { AuditLogPage } from "@/components/admin/audit-log";

export const metadata: Metadata = { title: "Audit log" };

export default function AdminAuditLogPage() {
  return <AuditLogPage />;
}
