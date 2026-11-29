import { Suspense } from "react";

import { AppFrame } from "@/components/shell/app-frame";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";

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
