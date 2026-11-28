"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { ThemeToggle } from "@/components/app/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMounted } from "@/hooks/use-mounted";

import { Swatches, TypeScale } from "./foundations";
import { Gallery } from "./gallery";
import { GalleryExtra } from "./gallery-extra";
import { MotionDemo } from "./motion-demo";
import { ConsultationScene, FrontDeskScene, TodayScene } from "./scenes";

const THEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
] as const;

function Section({
  id,
  eyebrow,
  title,
  description,
  children,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-6">
      <div className="max-w-2xl space-y-2">
        {eyebrow && <p className="text-sm font-medium text-clay-text">{eyebrow}</p>}
        <h2 className="font-display text-4xl leading-tight text-ink-heading">{title}</h2>
        {description && <p className="text-ink-muted">{description}</p>}
      </div>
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
              ["today", "Overview"],
              ["front-desk", "Front desk"],
              ["consultation", "Consultation"],
              ["foundations", "Foundations"],
              ["motion", "Motion"],
              ["catalog", "Catalogue"],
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

      <main className="mx-auto max-w-7xl space-y-24 px-4 pt-14 pb-24">
        <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <p className="text-sm font-medium text-clay-text">CaseFlow interface · development reference</p>
            <h1 className="font-display text-6xl leading-[1.02] text-ink-heading md:text-7xl">
              Calm screens for <em>busy</em> clinics.
            </h1>
            <p className="max-w-xl text-lg text-ink-muted">
              Every component in the Sage and paper theme, shown the way CaseFlow uses it. Switch Light and
              Dark above; all colours come from <code className="font-mono text-base">globals.css</code>.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-4 border-l border-line pl-6">
            {[
              ["40+", "components"],
              ["2", "themes"],
              ["5", "animated pieces"],
            ].map(([n, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="font-display text-4xl text-ink-heading">{n}</dd>
                <dd className="text-sm text-ink-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <Section
          id="today"
          eyebrow="Overview"
          title="The day at a glance"
          description="Stat cards with rolling numbers and a week chart. Sample data."
        >
          <TodayScene />
        </Section>

        <Section
          id="front-desk"
          eyebrow="Reception"
          title="Front desk"
          description="Queue rows with status badges and actions, and a check-in form with floating labels, choice chips and a morphing button."
        >
          <FrontDeskScene />
        </Section>

        <Section
          id="consultation"
          eyebrow="Doctor"
          title="Consultation"
          description="Patient header with the allergy alert, sliding tabs, symptom chips, vitals, a drug picker, and a confirmed completion."
        >
          <ConsultationScene />
        </Section>

        <Section id="foundations" eyebrow="Foundations" title="Colour and type">
          <Swatches />
          <TypeScale />
        </Section>

        <Section id="motion" eyebrow="Motion" title="Movement, kept quiet">
          <MotionDemo />
        </Section>

        <Section
          id="catalog"
          eyebrow="Reference"
          title="Component catalogue"
          description="Every component on its own, for building new screens."
        >
          <Gallery />
          <GalleryExtra />
        </Section>
      </main>
    </>
  );
}
