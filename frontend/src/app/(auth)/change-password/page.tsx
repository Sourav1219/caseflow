import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { SessionGuard } from "@/components/auth/session-guard";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Change password", robots: { index: false, follow: false } };

// Reads the session before rendering (see the (app) layout); allowed to block on the server.
export const instant = false;

export default function ChangePasswordPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-4">
      <div className="flex items-center justify-between">
        <Link href="/" aria-label="CaseFlow home" className="rounded-md no-underline">
          <Logo />
        </Link>
        <ThemeToggle />
      </div>
      <div className="my-auto py-8">
        <Card>
          <CardContent>
            <h1 className="font-display text-3xl">Change your password</h1>
            <Suspense fallback={<Skeleton className="mt-6 h-72 w-full" />}>
              <SessionGuard allowPasswordChange>
                {(user) => (
                  <>
                    <p className="mt-2 mb-6 text-sm text-ink-muted">
                      {user.must_change_password
                        ? "You're using a temporary password. Choose your own to continue."
                        : `Signed in as ${user.username}.`}
                    </p>
                    <ChangePasswordForm user={user} />
                  </>
                )}
              </SessionGuard>
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
