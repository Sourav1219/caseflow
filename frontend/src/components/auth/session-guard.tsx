/**
 * Server component used by the signed-in layouts: verifies the user with Django, then enforces
 * "signed in", "password changed" and "right role" before rendering anything.
 */
import "server-only";

import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import type { Me, Role } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";

import { ServerUnavailable } from "./server-unavailable";
import { SessionRestore } from "./session-restore";

export interface SessionGuardProps {
  /** Roles allowed here; omit to allow any signed-in user. */
  roles?: Role[];
  /** True only for the change-password page itself. */
  allowPasswordChange?: boolean;
  children: (user: Me) => ReactNode;
}

export async function SessionGuard({ roles, allowPasswordChange = false, children }: SessionGuardProps) {
  const session = await getSession();
  if (session.status === "anonymous") redirect("/login");
  if (session.status === "expired") return <SessionRestore />;
  if (session.status === "unavailable") return <ServerUnavailable />;

  const { user } = session;
  if (user.must_change_password && !allowPasswordChange) redirect("/change-password");
  if (roles && !roles.includes(user.role)) redirect("/403");
  return children(user);
}
