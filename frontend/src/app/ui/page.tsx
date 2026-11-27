import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Showcase } from "./_components/showcase";

export const metadata: Metadata = { title: "UI showcase" };

async function ShowcaseAtRequestTime() {
  await connection(); // render per request (the calendar reads the current date)
  return <Showcase />;
}

/** Dev-only design reference. In a production build this route is a real 404. */
export default function UiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading showcase…</p>}>
      <ShowcaseAtRequestTime />
    </Suspense>
  );
}
