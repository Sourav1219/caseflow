import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/app/logo";
import { VerifyResult } from "@/components/prescriptions/verify-result";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Verify a prescription",
  robots: { index: false, follow: false },
};

async function Screen({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <VerifyResult token={decodeURIComponent(token)} />;
}

/** Public (no login): the page behind the QR code printed on a prescription. */
export default function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-4 py-10">
      <Link href="/" aria-label="CaseFlow home" className="rounded-md no-underline">
        <Logo />
      </Link>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-lg" />}>
        <Screen params={params} />
      </Suspense>
    </main>
  );
}
