"use client";

import { useCallback } from "react";

/**
 * A ref that points an element's `src` or `href` at a private object URL for `blob`, and releases the
 * URL when the element goes away or the blob changes. Files fetched with the session cookie can be
 * shown this way without ever having a public address.
 */
export function useBlobUrlRef<T extends HTMLElement>(blob: Blob | undefined, attribute: "src" | "href") {
  return useCallback(
    (node: T | null) => {
      if (!node || !blob) return;
      const url = URL.createObjectURL(blob);
      node.setAttribute(attribute, url);
      return () => URL.revokeObjectURL(url);
    },
    [attribute, blob],
  );
}
