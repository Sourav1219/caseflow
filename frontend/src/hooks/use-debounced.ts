"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * `value`, once it has stopped changing for `delay` ms. Compared by content (JSON), so callers may
 * pass a fresh object each render (`{ search, ageMin }`): comparing by identity restarted the timer
 * on every render and re-rendered the page every `delay` ms forever. Values must be JSON-safe.
 */
export function useDebounced<T>(value: T, delay = 300): T {
  const key = JSON.stringify(value);
  const [settledKey, setSettledKey] = useState(key);
  useEffect(() => {
    if (key === settledKey) return;
    const timer = setTimeout(() => setSettledKey(key), delay);
    return () => clearTimeout(timer);
  }, [key, settledKey, delay]);
  return useMemo(() => JSON.parse(settledKey) as T, [settledKey]);
}
