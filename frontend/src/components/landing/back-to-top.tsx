"use client";

import { ArrowUpIcon } from "lucide-react";

import { useLenis } from "@/components/fx/lenis-provider";
import { Button } from "@/components/ui/button";

/** Scrolls to the top (smoothly with Lenis) and moves focus to the page's main content. */
export function BackToTop() {
  const lenis = useLenis();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-on-inverse-body hover:bg-inverse-raised hover:text-on-inverse"
      onClick={() => {
        if (lenis) lenis.scrollTo(0);
        else window.scrollTo({ top: 0 });
        document.getElementById("main")?.focus({ preventScroll: true });
      }}
    >
      Back to top <ArrowUpIcon data-icon="inline-end" />
    </Button>
  );
}
