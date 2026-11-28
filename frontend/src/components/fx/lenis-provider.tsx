"use client";

/**
 * Smooth scrolling with Lenis, driven by GSAP's ticker so ScrollTrigger stays in sync.
 * Use ONLY in the (marketing) route group; the app itself uses native scrolling.
 * Disabled automatically when the user prefers reduced motion.
 * `useLenis()` returns the running instance (null when smooth scroll is off) for anchor links.
 */
import Lenis from "lenis";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { gsap, ScrollTrigger } from "@/lib/gsap";

const LenisContext = createContext<Lenis | null>(null);

/** The active Lenis instance, or null (reduced motion, outside the marketing pages, before mount). */
export function useLenis(): Lenis | null {
  return useContext(LenisContext);
}

export function LenisProvider({ children }: { children: ReactNode }) {
  const [lenis, setLenis] = useState<Lenis | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let instance: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    const start = () => {
      if (instance) return;
      const created = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true });
      const onTick = (time: number) => created.raf(time * 1000);
      created.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);
      instance = created;
      tick = onTick;
      setLenis(created);
    };

    const stop = () => {
      if (!instance || !tick) return;
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33); // GSAP defaults
      instance.destroy();
      instance = null;
      tick = null;
      setLenis(null);
    };

    const sync = () => (query.matches ? stop() : start());
    sync();
    query.addEventListener("change", sync);
    return () => {
      query.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return <LenisContext value={lenis}>{children}</LenisContext>;
}
