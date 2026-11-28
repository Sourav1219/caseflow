"use client";

import type Lenis from "lenis";

/**
 * Scrolls to the section with this id (smoothly through Lenis when it runs, instantly otherwise),
 * updates the URL hash and moves keyboard focus there. Returns false if the section isn't on the page.
 */
export function scrollToSection(id: string, lenis: Lenis | null): boolean {
  const target = document.getElementById(id);
  if (!target) return false;
  // Sections carry scroll-margin-top (room for the floating navbar); Lenis and the browser both
  // honour it, so no extra offset is added here.
  if (lenis) lenis.scrollTo(target);
  else target.scrollIntoView({ block: "start" });
  window.history.replaceState(null, "", `#${id}`);
  target.focus({ preventScroll: true });
  return true;
}
