"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * True while the media query matches. Always false on the server and during hydration, so the
 * server markup and the first client render agree; it switches right after.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
