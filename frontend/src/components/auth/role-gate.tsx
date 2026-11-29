/** Server component for a section layout: only `role` may see these pages, others go to /403. */
import "server-only";

import { Suspense, type ReactNode } from "react";

import { PageSkeleton } from "@/components/shell/shell-skeleton";
import type { Role } from "@/lib/auth/roles";

import { SessionGuard } from "./session-guard";

export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SessionGuard roles={[role]}>{() => children}</SessionGuard>
    </Suspense>
  );
}
