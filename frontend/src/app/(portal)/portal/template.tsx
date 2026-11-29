import { PageTransition } from "@/components/app/page-transition";

export default function PortalTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
