import { RoleGate } from "@/components/auth/role-gate";

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate role="DOCTOR">{children}</RoleGate>;
}
