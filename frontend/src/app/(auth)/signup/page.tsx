import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { BrandPanel } from "@/components/auth/brand-panel";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <BrandPanel />
      <div className="flex flex-col px-4 py-4 sm:px-8">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="CaseFlow home" className="rounded-md no-underline lg:invisible">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="m-auto w-full max-w-sm py-10">
          <h1 className="font-display text-4xl">Create your account</h1>
          <p className="mt-2 text-sm text-ink-muted">
            For patients of the clinic: book visits and see your prescriptions. Doctors and front desk staff
            get their login from the clinic admin.
          </p>
          {/* The public footer says the same; this page has its own layout (audit D05). */}
          <p className="mt-2 mb-8 text-xs text-ink-muted">
            CaseFlow is a demo: please use made-up details, not your real health information.
          </p>
          <SignupForm />
        </div>
      </div>
    </div>
  );
}
