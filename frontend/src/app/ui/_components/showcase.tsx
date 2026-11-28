"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { ThemeToggle } from "@/components/app/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useMounted } from "@/hooks/use-mounted";

import { Swatches, TypeScale } from "./foundations";
import { Gallery } from "./gallery";
import { GalleryExtra } from "./gallery-extra";
import { MotionDemo } from "./motion-demo";

const THEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
] as const;

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <h2 className="font-display text-3xl">{title}</h2>
      {children}
    </section>
  );
}

export function Showcase() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted(); // the stored theme is only known in the browser

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          <span className="font-display text-2xl">CaseFlow</span>
          <Badge className="font-mono">/ui · dev only</Badge>
          <nav className="hidden flex-1 gap-1 md:flex">
            {[
              ["colors", "Colours"],
              ["type", "Type"],
              ["components", "Components"],
              ["motion", "Motion"],
            ].map(([id, label]) => (
              <Button key={id} asChild variant="ghost" size="sm">
                <a href={`#${id}`}>{label}</a>
              </Button>
            ))}
          </nav>
          <div
            className="ml-auto flex items-center gap-1 rounded-lg border border-line bg-card p-0.5"
            role="group"
            aria-label="Theme"
          >
            {THEMES.map(({ value, label, icon: Icon }) => (
              <Button
                key={value}
                size="xs"
                variant="ghost"
                aria-pressed={mounted && theme === value}
                className={
                  mounted && theme === value
                    ? "bg-subtle text-ink-heading shadow-highlight hover:bg-subtle"
                    : "text-ink-muted hover:text-ink-heading"
                }
                onClick={() => setTheme(value)}
              >
                <Icon /> {label}
              </Button>
            ))}
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-14 px-4 py-10">
        <div className="space-y-2">
          <h1 className="font-display text-6xl">Sage and paper</h1>
          <p className="max-w-2xl text-muted-foreground">
            Theme reference: switch Light / Dark above and check every block in both. Colours come only from
            CSS variables in <code className="font-mono text-sm">globals.css</code>.
          </p>
        </div>

        <Section id="colors" title="Colours">
          <Swatches />
        </Section>
        <Separator />
        <Section id="type" title="Type scale">
          <TypeScale />
        </Section>
        <Separator />
        <Section id="components" title="Components">
          <Gallery />
          <h3 className="pt-6 font-display text-2xl">Added in the component upgrade</h3>
          <GalleryExtra />
        </Section>
        <Separator />
        <Section id="motion" title="Motion">
          <MotionDemo />
        </Section>
      </main>
    </>
  );
}
