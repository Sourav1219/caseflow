import { RoleGate } from "@/components/auth/role-gate";

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate role="RECEPTIONIST">{children}</RoleGate>;
}
