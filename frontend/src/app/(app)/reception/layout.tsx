import { RoleGate } from "@/components/auth/role-gate";

// Reads the session (Django /api/auth/me/ with the request's cookie) before rendering, on purpose:
// nothing here may show before the role check. Next's guide for auth with Cache Components says to let
// such segments block on the server, which also stops the dev "instant navigation" insight for them.
export const instant = false;

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate role="RECEPTIONIST">{children}</RoleGate>;
}
