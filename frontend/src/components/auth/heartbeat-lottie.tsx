"use client";

/**
 * Plays the stethoscope/heartbeat Lottie with colours read from the theme. The player's WASM file
 * is bundled with the app instead of being fetched from a public CDN. Reduced motion: one still
 * frame. Decorative.
 */
import { DotLottieReact, setWasmUrl } from "@lottiefiles/dotlottie-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import { useMediaQuery } from "@/hooks/use-media-query";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { heartbeatAnimation, type Rgb } from "./heartbeat-animation";

setWasmUrl(new URL("@lottiefiles/dotlottie-web/dotlottie-player.wasm", import.meta.url).toString());

/** The element's computed text colour ("rgb(r, g, b)") as Lottie's 0..1 triple. */
function colorOf(element: HTMLElement): Rgb {
  const [r, g, b] = getComputedStyle(element)
    .color.match(/[\d.]+/g)!
    .map(Number);
  return [r / 255, g / 255, b / 255];
}

export function HeartbeatLottie({ className }: { className?: string }) {
  // The panel is hidden below 1024px: don't load the player there at all.
  const visible = useMediaQuery("(min-width: 1024px)");
  const reduced = usePrefersReducedMotion();
  const { resolvedTheme } = useTheme();
  const lineRef = useRef<HTMLSpanElement>(null);
  const accentRef = useRef<HTMLSpanElement>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    // Next frame: the theme class has been applied, so the computed colours are current.
    const frame = requestAnimationFrame(() => {
      if (!visible || !lineRef.current || !accentRef.current) return;
      setData(
        heartbeatAnimation({
          line: colorOf(lineRef.current),
          accent: colorOf(accentRef.current),
          animated: !reduced,
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, reduced, resolvedTheme]);

  return (
    <div aria-hidden className={cn("aspect-[4/3] w-full", className)}>
      <span ref={lineRef} className="hidden text-on-inverse" />
      <span ref={accentRef} className="hidden text-on-inverse-accent" />
      {visible && data ? (
        <DotLottieReact
          key={`${resolvedTheme}-${reduced}`}
          data={data}
          autoplay={!reduced}
          loop={!reduced}
          className="size-full"
        />
      ) : null}
    </div>
  );
}
