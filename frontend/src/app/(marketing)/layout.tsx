import { SiteHeader } from "@/components/app/site-header";
import { LenisProvider } from "@/components/fx/lenis-provider";

/** Public pages: the only place smooth scrolling (Lenis) and heavy animation are allowed. */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <LenisProvider>
      <SiteHeader
        links={[
          { href: "/", label: "Home" },
          { href: "/about", label: "About" },
          { href: "/login", label: "Log in" },
        ]}
      />
      <main className="mx-auto max-w-6xl px-4">{children}</main>
    </LenisProvider>
  );
}
