"use client";

/**
 * Landing accent comparison: the real landing page in a frame, with a switch between the live ochre
 * accent and the original clay (the product's accent), light or dark, plus a jump menu. The accent is
 * the `.landing-accent` class on the public pages' wrapper (globals.css); this page only removes or
 * restores that class inside the frame, so nothing is injected. `?accent=original&theme=dark` opens a
 * given view. History and the colours that were tried: docs/design/README.md ("Landing accent").
 */
import { useTheme } from "next-themes";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

const ACCENTS = [
  { id: "ochre", name: "Ochre (live on the public pages)", swatch: "bg-ochre" },
  { id: "original", name: "Original clay (the app's accent)", swatch: "bg-clay" },
] as const;
type AccentId = (typeof ACCENTS)[number]["id"];

const SECTIONS = [
  { id: "hero-title", label: "Hero" },
  { id: "how-it-works", label: "How it works" },
  { id: "features", label: "Features" },
  { id: "portals", label: "Portals" },
  { id: "preview", label: "Product preview" },
] as const;

export function AccentLab() {
  const params = useSearchParams();
  const { setTheme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const [accent, setAccent] = useState<AccentId>(() =>
    params.get("accent") === "original" ? "original" : "ochre",
  );

  // ?theme=dark|light opens in that theme (once).
  useEffect(() => {
    const wanted = params.get("theme");
    if (wanted === "dark" || wanted === "light") setTheme(wanted);
  }, [params, setTheme]);

  const apply = useCallback(() => {
    frame.current?.contentDocument
      ?.querySelector("[data-public-pages]")
      ?.classList.toggle("landing-accent", accent === "ochre");
  }, [accent]);

  useEffect(() => {
    apply();
    const url = new URL(window.location.href);
    url.searchParams.set("accent", accent);
    window.history.replaceState(null, "", url);
  }, [apply, accent]);

  const prepare = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    apply();
    const hide = doc.createElement("style");
    hide.textContent = "nextjs-portal { display: none !important; }";
    doc.head.append(hide);
    // Links to the app open in a new tab; the demo stays on the landing page.
    doc.addEventListener(
      "click",
      (event) => {
        const link = (event.target as Element | null)?.closest?.("a");
        const href = link?.getAttribute("href") ?? "";
        if (!link || href.startsWith("#") || href.startsWith("/#") || href === "/") return;
        event.preventDefault();
        event.stopPropagation();
        window.open(href, "_blank", "noopener");
      },
      true,
    );
  };

  const jump = (id: string) => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    if (id === "hero-title") frame.current?.contentWindow?.scrollTo({ top: 0, behavior: "instant" });
    else doc.getElementById(id)?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] bg-paper">
      <header className="border-b border-line bg-card">
        <div className="mx-auto max-w-6xl space-y-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <span className="font-display text-2xl text-ink-heading">CaseFlow</span>
              <h1 className="border-l border-line pl-3 font-sans text-sm font-medium text-ink-muted">
                Landing page accent
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="jump">
                Jump to a section
              </label>
              <select
                id="jump"
                defaultValue=""
                onChange={(event) => {
                  jump(event.target.value);
                  event.target.value = "";
                }}
                className="h-9 rounded-pill border border-line bg-card px-3 text-sm text-ink-body"
              >
                <option value="" disabled>
                  Jump to a section
                </option>
                {SECTIONS.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.label}
                  </option>
                ))}
              </select>
              <ThemeToggle reveal={false} />
            </div>
          </div>
          <div role="group" aria-label="Accent colour" className="grid gap-2 sm:grid-cols-2">
            {ACCENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={accent === item.id}
                onClick={() => setAccent(item.id)}
                className={cn(
                  "flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:shadow-[var(--focus-ring)]",
                  accent === item.id
                    ? "border-line-strong bg-subtle font-medium text-ink-heading shadow-highlight"
                    : "border-line text-ink-body hover:bg-subtle",
                )}
              >
                <span aria-hidden className={cn("size-5 shrink-0 rounded-full", item.swatch)} />
                {item.name}
              </button>
            ))}
          </div>
        </div>
      </header>
      <iframe
        ref={frame}
        title="CaseFlow landing page with the selected accent"
        src="/"
        onLoad={prepare}
        className="size-full border-0"
      />
    </div>
  );
}
