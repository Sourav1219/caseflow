import { PageTransition } from "@/components/app/page-transition";

export default function DoctorTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
