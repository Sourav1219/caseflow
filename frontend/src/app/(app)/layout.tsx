import type { Metadata } from "next";
import { Suspense } from "react";

import { AppFrame } from "@/components/shell/app-frame";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";

// Reads the session (Django /api/auth/me/ with the request's cookie) before rendering, on purpose:
// nothing here may show before the role check. Next's guide for auth with Cache Components says to let
// such segments block on the server, which also stops the dev "instant navigation" insight for them.
export const instant = false;

// Signed-in pages are never indexed by search engines (audit D07); robots.ts also asks crawlers to stay out.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Staff area (doctor, reception, admin): any signed-in staff member gets the shell; each section's
 * own layout then requires its role.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppFrame roles={["ADMIN", "DOCTOR", "RECEPTIONIST"]}>{children}</AppFrame>
    </Suspense>
  );
}
