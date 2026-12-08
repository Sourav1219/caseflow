"use client";

/**
 * Floating pill navbar for the public pages (Sage and paper: no glass or blur). At the top it is
 * transparent and wide; once the page scrolls it shrinks into a solid card pill with a hairline and
 * the raised-card shadow (CSS transitions). Link hover: Skiper UI's text roll (TextRoll, skiper58),
 * triggered by the whole link. Theme toggle: Skiper's half-moon with the circular reveal. Below
 * 768px the links move into a sheet menu.
 */
import { MenuIcon } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { ArrowIcon } from "@/components/fx/animated-icons";
import { useLenis } from "@/components/fx/lenis-provider";
import { TextRoll } from "@/components/fx/text-roll";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { AnchorLink } from "./anchor-link";
import { NAV_ITEMS } from "./content";
import { scrollToSection } from "./scroll";

export function LandingNavbar() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const pendingSection = useRef<string | null>(null);
  const lenis = useLenis();
  const pathname = usePathname();

  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3 sm:pt-4">
      <nav
        aria-label="Main"
        data-scrolled={scrolled || undefined}
        className="pointer-events-auto flex h-14 w-full max-w-6xl items-center gap-2 rounded-pill border border-transparent px-2 pl-4 transition-[max-width,height,background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] data-scrolled:h-13 data-scrolled:max-w-3xl data-scrolled:border-line data-scrolled:bg-card data-scrolled:shadow-card motion-reduce:transition-none"
      >
        <Link href="/" aria-label="CaseFlow home" className="mr-auto shrink-0 rounded-md">
          <Logo />
        </Link>

        <ul className="hidden items-center md:flex" onMouseLeave={() => setHovered(null)}>
          {NAV_ITEMS.map((item) => (
            <li key={item.id}>
              <AnchorLink
                section={item.id}
                onMouseEnter={() => setHovered(item.id)}
                onFocus={() => setHovered(item.id)}
                onBlur={() => setHovered(null)}
                className="block rounded-pill px-3.5 py-2 text-sm text-ink-body no-underline transition-colors hover:text-ink-heading"
              >
                <TextRoll active={hovered === item.id}>{item.label}</TextRoll>
              </AnchorLink>
            </li>
          ))}
        </ul>

        <ThemeToggle />
        <Button asChild size="sm" variant="ghost" className="hidden sm:inline-flex">
          <Link href="/signup">Sign up</Link>
        </Button>
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href="/login">
            Log in <ArrowIcon />
          </Link>
        </Button>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            onCloseAutoFocus={(event) => {
              // Scroll once the sheet has closed and released its scroll lock.
              const id = pendingSection.current;
              if (!id) return;
              pendingSection.current = null;
              if (scrollToSection(id, lenis)) event.preventDefault();
            }}
          >
            <SheetHeader className="px-6 pt-6">
              <SheetTitle className="font-display text-2xl">Menu</SheetTitle>
              <SheetDescription>Jump to a part of the page, sign up or log in.</SheetDescription>
            </SheetHeader>
            <ul className="flex flex-col gap-1 px-3">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/#${item.id}`}
                    onClick={(event) => {
                      setMenuOpen(false);
                      if (pathname === "/") {
                        event.preventDefault();
                        pendingSection.current = item.id;
                      }
                    }}
                    className="block rounded-md px-3 py-3 font-display text-2xl text-ink-heading no-underline hover:bg-subtle"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <SheetFooter className="px-6 pb-6">
              <Button asChild size="lg" variant="outline">
                <Link href="/signup" onClick={() => setMenuOpen(false)}>
                  Create an account
                </Link>
              </Button>
              <Button asChild size="lg">
                <Link href="/login" onClick={() => setMenuOpen(false)}>
                  Log in <ArrowIcon />
                </Link>
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
