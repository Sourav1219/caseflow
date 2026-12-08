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

/** Patient portal: sidebar on larger screens, a row of tabs on phones. */
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppFrame roles={["PATIENT"]} mobileNav="tabs">
        {children}
      </AppFrame>
    </Suspense>
  );
}
