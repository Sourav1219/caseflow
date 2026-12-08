import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { BrandPanel } from "@/components/auth/brand-panel";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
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
          <h1 className="font-display text-4xl">Welcome back</h1>
          <p className="mt-2 mb-8 text-sm text-ink-muted">Log in to your CaseFlow account.</p>
          <LoginForm />
          <p className="mt-6 text-center text-sm text-ink-muted">
            New patient?{" "}
            <Link href="/signup" className="font-medium text-ochre underline-offset-4 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
