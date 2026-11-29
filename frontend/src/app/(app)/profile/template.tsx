import { PageTransition } from "@/components/app/page-transition";

export default function ProfileTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
