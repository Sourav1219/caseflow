import { SiteFooter } from "@/components/app/site-footer";
import { LenisProvider } from "@/components/fx/lenis-provider";
import { LandingNavbar } from "@/components/landing/landing-navbar";

/**
 * Public pages: the only place smooth scrolling (Lenis) and heavy animation are allowed. `landing-accent`
 * gives them the ochre accent (globals.css); the app screens keep clay.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <LenisProvider>
      <a
        href="#main"
        className="sr-only rounded-pill bg-primary px-4 py-2 text-sm text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]"
      >
        Skip to content
      </a>
      <div data-public-pages className="landing-accent flex min-h-dvh flex-col">
        <LandingNavbar />
        <main id="main" tabIndex={-1} className="flex-1 outline-none focus-visible:shadow-none">
          {children}
        </main>
        <SiteFooter />
      </div>
    </LenisProvider>
  );
}
