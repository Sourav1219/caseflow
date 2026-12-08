import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BannerLab } from "./banner-lab";

export const metadata: Metadata = { title: "Lab: banner art" };

/** Dev-only preview of the banner drawings with sample figures; no sign-in needed, any role can look. */
export default function BannerLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="min-h-dvh bg-paper px-6 py-8 md:px-12">
      <div className="mx-auto max-w-[69rem]">
        <h1 className="mb-6 font-display text-3xl text-ink-heading">Dashboard banner art: patient portal</h1>
        <BannerLab />
      </div>
    </main>
  );
}
