/** Roles, where each one lives, and safe post-login redirects. Used on the server and the client. */
import type { components } from "@/types/api";

export type Me = components["schemas"]["Me"];
export type Role = Me["role"];

export const ROLE_HOME: Record<Role, string> = {
  ADMIN: "/admin",
  DOCTOR: "/doctor",
  RECEPTIONIST: "/reception",
  PATIENT: "/portal",
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  DOCTOR: "Doctor",
  RECEPTIONIST: "Reception",
  PATIENT: "Patient portal",
};

export function profilePath(role: Role): string {
  return role === "PATIENT" ? "/portal/profile" : "/profile";
}

function within(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`);
}

/**
 * Where to go after logging in. `next` is only honoured when it is a path on this site inside the
 * user's own area, so a crafted link can't send them elsewhere (open redirect) or to a 403.
 */
export function afterLoginPath(role: Role, next: string | null | undefined): string {
  const home = ROLE_HOME[role];
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  const allowed = role === "PATIENT" ? [home] : [home, "/profile"];
  return allowed.some((base) => within(next, base)) ? next : home;
}
