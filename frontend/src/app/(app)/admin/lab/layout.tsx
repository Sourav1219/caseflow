import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { LenisProvider } from "@/components/fx/lenis-provider";

import { LabSwitcher } from "./_lab/lab-switcher";
import { LabKeyframes } from "./_lab/tube";

/**
 * Dashboard lab (dev only): three directions for the admin dashboard redesign, inside the real app
 * shell, with a fixed sample clinic (`_lab/sample.ts`). Smooth scroll (Lenis) as on the landing page.
 */
export default function DashboardLabLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <LenisProvider>
      <LabKeyframes />
      <LabSwitcher />
      {children}
    </LenisProvider>
  );
}
