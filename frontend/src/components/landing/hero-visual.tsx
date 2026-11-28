"use client";

/**
 * Right side of the hero. Shows the static SVG heart first; on screens of 768px and up (and when
 * motion is allowed) it loads the 3D scene once the page has finished loading and the browser is
 * idle, then cross-fades to it. Three.js is in its own chunk, so it never delays the hero text.
 */
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { useMediaQuery } from "@/hooks/use-media-query";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { HeartFallback } from "./heart-fallback";

const HeartScene = dynamic(() => import("./heart-scene").then((m) => m.HeartScene), {
  ssr: false,
});

/** Resolves after the window load event and the next idle period. */
function whenIdleAfterLoad(run: () => void): () => void {
  let idleId: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(run, { timeout: 2500 });
    else timer = setTimeout(run, 400);
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
  return () => {
    window.removeEventListener("load", schedule);
    if (idleId !== undefined) window.cancelIdleCallback(idleId);
    if (timer !== undefined) clearTimeout(timer);
  };
}

export function HeroVisual({ className }: { className?: string }) {
  const wide = useMediaQuery("(min-width: 768px)");
  const reduced = usePrefersReducedMotion();
  const [idle, setIdle] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const wants3d = wide && !reduced;

  useEffect(() => {
    if (!wants3d || idle) return;
    return whenIdleAfterLoad(() => setIdle(true));
  }, [wants3d, idle]);

  const show3d = wants3d && idle;

  return (
    <div aria-hidden className={cn("relative aspect-square w-full", className)}>
      <HeartFallback
        className={cn(
          "absolute inset-0 transition-opacity duration-700",
          show3d && sceneReady && "opacity-0",
        )}
      />
      {show3d ? (
        <HeartScene
          className={cn(
            "absolute inset-0 opacity-0 transition-opacity duration-700",
            sceneReady && "opacity-100",
          )}
          onReady={() => setSceneReady(true)}
        />
      ) : null}
    </div>
  );
}
