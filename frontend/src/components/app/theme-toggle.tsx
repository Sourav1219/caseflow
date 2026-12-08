"use client";

/**
 * Light/dark switch with Skiper UI's rotating half-moon icon.
 * Source: Skiper UI "skiper26 Theme toggle btn" — https://skiper-ui.com (free tier; attribution to
 * Skiper UI required by its licence). Adapted: our ghost icon Button, currentColor instead of
 * black/white, 300 ms turn (in-app motion rule), no spin on first paint, instant for reduced motion.
 * It also takes Skiper's circular View-Transition reveal: the new theme grows as a circle from the
 * button, everywhere (the user's choice; `reveal={false}` turns it off). Browsers without the API, and
 * reduced motion, switch instantly.
 */
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import type { MouseEvent } from "react";

import { Button } from "@/components/ui/button";
import { useMounted } from "@/hooks/use-mounted";
import { usePrefersReducedMotion } from "@/lib/motion";

/**
 * Switches to `next`, revealing it as a circle that grows from (x, y) where the browser can. Also used
 * by the command menu (from the top bar's toggle).
 */
export function switchTheme(
  next: "light" | "dark",
  setTheme: (theme: string) => void,
  { reveal = true, x, y }: { reveal?: boolean; x: number; y: number },
) {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reveal || prefersReduced || !document.startViewTransition) {
    setTheme(next);
    return;
  }
  const root = document.documentElement;
  root.style.setProperty("--reveal-x", `${x}px`);
  root.style.setProperty("--reveal-y", `${y}px`);
  root.classList.add("theme-reveal");
  const transition = document.startViewTransition(() => {
    // next-themes switches the class in an effect, which can run after the transition's "new"
    // snapshot; switch it here synchronously and let next-themes catch up (same value).
    root.classList.remove("light", "dark");
    root.classList.add(next);
    root.style.colorScheme = next;
    setTheme(next);
  });
  void transition.finished.finally(() => root.classList.remove("theme-reveal"));
}

export function ThemeToggle({ className, reveal = true }: { className?: string; reveal?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const reduced = usePrefersReducedMotion();
  const isDark = mounted && resolvedTheme === "dark";
  const turn = { ease: "easeInOut", duration: reduced ? 0 : 0.3 } as const;

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    switchTheme(resolvedTheme === "dark" ? "light" : "dark", setTheme, {
      reveal,
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    });
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label="Toggle light and dark theme"
      data-theme-toggle
      onClick={toggle}
    >
      {/* Re-keyed after mount so a dark start doesn't play the turn on first paint. */}
      <svg key={mounted ? "client" : "server"} viewBox="0 0 240 240" aria-hidden className="size-[18px]">
        <motion.g initial={false} animate={{ rotate: isDark ? -180 : 0 }} transition={turn}>
          <path
            d="M120 67.5C149.25 67.5 172.5 90.75 172.5 120C172.5 149.25 149.25 172.5 120 172.5"
            className="fill-current"
          />
          <path d="M120 67.5C90.75 67.5 67.5 90.75 67.5 120C67.5 149.25 90.75 172.5 120 172.5" fill="none" />
        </motion.g>
        <motion.path
          initial={false}
          animate={{ rotate: isDark ? 180 : 0 }}
          transition={turn}
          d="M120 3.75C55.5 3.75 3.75 55.5 3.75 120C3.75 184.5 55.5 236.25 120 236.25C184.5 236.25 236.25 184.5 236.25 120C236.25 55.5 184.5 3.75 120 3.75ZM120 214.5V172.5C90.75 172.5 67.5 149.25 67.5 120C67.5 90.75 90.75 67.5 120 67.5V25.5C172.5 25.5 214.5 67.5 214.5 120C214.5 172.5 172.5 214.5 120 214.5Z"
          className="fill-current"
        />
      </svg>
    </Button>
  );
}
