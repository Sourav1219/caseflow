"use client";

/**
 * TodayBanner: the top of every dashboard. A dark pine panel with the eyebrow (date and role), the
 * greeting, one short line, three figures that roll in (NumberFlow, as Skiper UI skiper37) and the two
 * main actions. On large screens a line drawing fills the right side: `art` (each role can have its
 * own), else our SageSprig growing out of the bottom right corner.
 * A figure without a value yet shows "–".
 */
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { AnimatedNumber } from "@/components/fx/animated-number";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { SageSprig } from "./sage-sprig";

export type FigureTone = "done" | "waiting" | "booked";

export interface BannerFigure {
  label: string;
  /** null = not available yet (shown as "–"). */
  value: number | null;
  /** Optional status marker before the label. */
  tone?: FigureTone;
}

export interface BannerLink {
  label: string;
  href: string;
  icon?: ReactNode;
}

export interface TodayBannerProps {
  eyebrow: ReactNode;
  greeting: string;
  context?: ReactNode;
  figures: BannerFigure[];
  /** Small print under the figures (e.g. when numbers arrive). */
  note?: string;
  action: BannerLink;
  secondary?: BannerLink;
  /** The drawing on the right (large screens). Size it with BANNER_ART_CLASS. Default: SageSprig. */
  art?: ReactNode;
}

/** Where a banner drawing sits: anchored to the bottom, a little taller than the banner. */
export const BANNER_ART_CLASS = "absolute inset-x-0 bottom-0 h-[112%] w-full";

const MARKER: Record<FigureTone, string> = {
  done: "bg-on-inverse-body",
  waiting: "border-2 border-on-inverse-accent",
  booked: "border-[1.5px] border-on-inverse-body/60",
};

export function TodayBanner({
  eyebrow,
  greeting,
  context,
  figures,
  note,
  action,
  secondary,
  art,
}: TodayBannerProps) {
  // The drawing's endless sway costs a repaint every frame, so pause it while it's scrolled out of
  // view (set on the DOM directly: no re-render). See `.cf-swing` in globals.css.
  const artRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = artRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      node.toggleAttribute("data-paused", !entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="grid gap-6 overflow-hidden rounded-lg bg-inverse p-4 text-on-inverse-body shadow-card sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="px-2 py-3 sm:px-4 lg:py-6 lg:pl-6">
        <div className="flex min-h-5 flex-wrap items-center gap-2 text-xs font-medium tracking-[0.14em] text-on-inverse-accent uppercase">
          {eyebrow}
        </div>
        <h2 className="mt-3 font-display text-4xl leading-[1.05] text-balance text-on-inverse sm:text-5xl">
          {greeting}
        </h2>
        {context ? <p className="mt-3 max-w-xl text-base leading-relaxed">{context}</p> : null}

        <dl className="mt-7 grid max-w-xl grid-cols-3 divide-x divide-on-inverse-line">
          {figures.map((figure) => (
            <div key={figure.label} className="min-w-0 px-4 first:pl-0 sm:px-5">
              <dt className="flex items-center gap-2 text-xs">
                {figure.tone ? (
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", MARKER[figure.tone])} />
                ) : null}
                <span className="break-words">{figure.label}</span>
              </dt>
              <dd className="mt-1.5 font-display text-4xl leading-none text-on-inverse sm:text-5xl">
                {figure.value === null ? (
                  <>
                    <span aria-hidden>–</span>
                    <span className="sr-only">not available yet</span>
                  </>
                ) : (
                  <AnimatedNumber value={figure.value} />
                )}
              </dd>
            </div>
          ))}
        </dl>
        {note ? <p className="mt-4 text-xs">{note}</p> : null}

        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Button asChild variant="inverse">
            <Link href={action.href}>
              {action.icon}
              {action.label} <ArrowIcon />
            </Link>
          </Button>
          {secondary ? (
            <Button
              asChild
              variant="outline"
              className="border-on-inverse-line bg-transparent text-on-inverse hover:bg-inverse-raised hover:text-on-inverse"
            >
              <Link href={secondary.href}>
                {secondary.icon}
                {secondary.label}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div ref={artRef} aria-hidden className="relative -my-5 -mr-5 hidden self-stretch lg:block">
        {art ?? <SageSprig className={BANNER_ART_CLASS} />}
      </div>
    </section>
  );
}
