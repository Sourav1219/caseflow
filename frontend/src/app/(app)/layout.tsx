import { Suspense } from "react";

import { AppFrame } from "@/components/shell/app-frame";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";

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
