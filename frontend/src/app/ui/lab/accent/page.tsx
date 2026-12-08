import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AccentLab } from "./accent-lab";

export const metadata: Metadata = { title: "Lab: landing accent" };

/** Dev-only preview of the landing page in each accent colour (no sign-in needed). */
export default function AccentLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <AccentLab />
    </Suspense>
  );
}
