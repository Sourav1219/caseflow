import { PageTransition } from "@/components/app/page-transition";

export default function ReceptionTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
