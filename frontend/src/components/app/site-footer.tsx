import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/app/logo";
import { AnimatedLink } from "@/components/fx/animated-link";
import { ScrollRevealText } from "@/components/fx/scroll-reveal-text";
import { AnchorLink } from "@/components/landing/anchor-link";
import { BackToTop } from "@/components/landing/back-to-top";
import { NAV_ITEMS } from "@/components/landing/content";

const linkClass = "text-on-inverse-body no-underline transition-colors hover:text-on-inverse";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-sans text-xs font-medium tracking-[0.16em] text-on-inverse uppercase">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-sm">{children}</ul>
    </nav>
  );
}

/**
 * Footer for the public pages: link columns, a giant wordmark whose letters gather as you reach the
 * end of the page (Skiper UI's scroll text, ScrollRevealText) and the credits. The "Animations: Skiper UI" credit is required
 * by Skiper UI's free-tier licence, so keep it visible.
 */
export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-inverse text-on-inverse-body">
      <div className="mx-auto max-w-6xl px-4 pt-16 pb-8 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="max-w-xs">
            <Logo inverse />
            <p className="mt-4 text-sm">
              Structured case taking for general-medicine clinics. A college project.
            </p>
          </div>
          <Column title="Product">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <AnchorLink section={item.id} className={linkClass}>
                  {item.label}
                </AnchorLink>
              </li>
            ))}
          </Column>
          <Column title="Project">
            <li>
              <Link href="/about" className={linkClass}>
                About
              </Link>
            </li>
            <li>
              <Link href="/login" className={linkClass}>
                Log in
              </Link>
            </li>
          </Column>
          <Column title="Credits">
            <li>
              Animations:{" "}
              <AnimatedLink
                href="https://skiper-ui.com"
                external
                className="text-on-inverse hover:text-on-inverse"
              >
                Skiper UI
              </AnimatedLink>
            </li>
            <li>Fonts: Newsreader, Inter, JetBrains Mono</li>
          </Column>
        </div>

        {/* Decorative repeat of the name: its letters gather as the page reaches the end. */}
        <div aria-hidden className="mt-14 -mb-[0.12em] overflow-x-clip pt-[0.08em] select-none">
          <ScrollRevealText
            text="CaseFlow"
            offset={["start end", "end end"]}
            className="text-[clamp(4rem,16vw,15rem)] leading-[0.9] tracking-tight whitespace-nowrap text-on-inverse"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-on-inverse-line pt-6 text-xs">
          <p>Demo data only. Not for real patient records.</p>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
