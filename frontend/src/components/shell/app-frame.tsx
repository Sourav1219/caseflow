/** Server component: verify the user, then render the shell around the page. */
import "server-only";

import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { AuthProvider } from "@/components/auth/auth-provider";
import { SessionGuard } from "@/components/auth/session-guard";
import { SIDEBAR_COOKIE } from "@/config/nav";
import type { Role } from "@/lib/auth/roles";

import { AppShell } from "./app-shell";

export async function AppFrame({
  roles,
  mobileNav,
  children,
}: {
  roles: Role[];
  mobileNav?: "sheet" | "tabs";
  children: ReactNode;
}) {
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  return (
    <SessionGuard roles={roles}>
      {(user) => (
        <AuthProvider initialUser={user}>
          <AppShell defaultCollapsed={collapsed} mobileNav={mobileNav}>
            {children}
          </AppShell>
        </AuthProvider>
      )}
    </SessionGuard>
  );
}
