"use client";

/**
 * The signed-in frame: collapsible sidebar (desktop/tablet), top bar and page area.
 * Below 768px staff get the sidebar as a sheet; patients get a scrollable row of tabs instead.
 * The collapsed state is kept in a cookie so the server renders the right width (no flash).
 */
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Logo } from "@/components/app/logo";
import { MenuIcon } from "@/components/fx/animated-icons";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { activeItem, NAV, SIDEBAR_COOKIE } from "@/config/nav";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

import { NavLinks } from "./nav-links";
import { TopBar } from "./top-bar";

/** Patient portal on phones: the sections as a row of pills under the top bar. */
function MobileTabs() {
  const { role } = useAuth();
  const pathname = usePathname();
  const current = activeItem(role, pathname)?.href;
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);

  return (
    <nav
      aria-label="Portal"
      className="sticky top-16 z-20 overflow-x-auto border-b border-line bg-paper md:hidden"
    >
      <ul className="flex w-max gap-1 p-2">
        {NAV[role].map((item) => (
          <li key={item.href}>
            <Link
              ref={item.href === current ? activeRef : undefined}
              href={item.href}
              aria-current={item.href === current ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-2 rounded-pill px-3 text-sm whitespace-nowrap no-underline",
                item.href === current ? "bg-accent-soft font-medium text-accent-text" : "text-ink-body",
              )}
            >
              <item.icon aria-hidden className="size-4" />
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AppShell({
  defaultCollapsed,
  mobileNav = "sheet",
  children,
}: {
  defaultCollapsed: boolean;
  mobileNav?: "sheet" | "tabs";
  children: ReactNode;
}) {
  const { role } = useAuth();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [sheetOpen, setSheetOpen] = useState(false);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };

  const brand = (
    <Link href={ROLE_HOME[role]} aria-label="CaseFlow home" className="rounded-md no-underline">
      <Logo className={cn(collapsed && "[&>span:last-child]:hidden")} />
    </Link>
  );

  return (
    <div className="flex min-h-dvh">
      <a
        href="#content"
        className="sr-only rounded-pill bg-primary px-4 py-2 text-sm text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]"
      >
        Skip to content
      </a>

      <aside
        data-collapsed={collapsed || undefined}
        className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-card transition-[width] duration-200 ease-out data-collapsed:w-[4.5rem] motion-reduce:transition-none md:flex"
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-line px-4",
            collapsed && "justify-center px-0",
          )}
        >
          {brand}
        </div>
        <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto p-3">
          <NavLinks collapsed={collapsed} pillId="sidebar-pill" />
        </nav>
        <div className="border-t border-line p-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn("w-full justify-start", collapsed && "justify-center px-0")}
          >
            {collapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
            {collapsed ? null : "Collapse"}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          menuButton={
            mobileNav === "sheet" ? (
              <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                    <MenuIcon open={sheetOpen} />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-72">
                  <div className="px-5 pt-5">
                    <SheetTitle className="font-display text-2xl">CaseFlow</SheetTitle>
                    <SheetDescription>{ROLE_LABEL[role]}</SheetDescription>
                  </div>
                  <nav aria-label="Main" className="px-3">
                    <NavLinks pillId="sheet-pill" onNavigate={() => setSheetOpen(false)} />
                  </nav>
                </SheetContent>
              </Sheet>
            ) : null
          }
        />
        {mobileNav === "tabs" ? <MobileTabs /> : null}
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none focus-visible:shadow-none sm:px-6 sm:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
