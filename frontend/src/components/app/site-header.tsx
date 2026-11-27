import Link from "next/link";

import { ThemeToggle } from "@/components/app/theme-toggle";
import { Button } from "@/components/ui/button";

export interface NavLink {
  href: string;
  label: string;
}

/** Minimal top bar shared by the placeholder layouts. Real navigation arrives with each section. */
export function SiteHeader({ links, tag }: { links: NavLink[]; tag?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="font-display text-2xl">CaseFlow</span>
          {tag ? <span className="font-mono text-xs text-muted-foreground uppercase">{tag}</span> : null}
        </Link>
        <nav className="flex flex-1 items-center gap-1 text-sm">
          {links.map((link) => (
            <Button key={link.href} asChild variant="ghost" size="sm">
              <Link href={link.href}>{link.label}</Link>
            </Button>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
