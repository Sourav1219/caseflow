"use client";

/**
 * Shown when the 15-minute access token has expired but the refresh cookie is still there. Server
 * layouts can't set cookies, so the browser renews the session here and reloads the page.
 */
import { useEffect, useRef } from "react";

import { Spinner } from "@/components/ui/spinner";
import { refreshSession } from "@/lib/api";

const GUARD_KEY = "caseflow-restored-at";

export function SessionRestore() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const toLogin = () => {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`/login?next=${next}`);
    };
    // If we renewed a moment ago and are back here, renewing isn't working: stop, don't loop.
    const last = Number(window.sessionStorage.getItem(GUARD_KEY) ?? 0);
    if (Date.now() - last < 10_000) return toLogin();
    void refreshSession().then((ok) => {
      if (!ok) return toLogin();
      window.sessionStorage.setItem(GUARD_KEY, String(Date.now()));
      window.location.reload();
    });
  }, []);

  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <p className="flex items-center gap-3 text-sm text-ink-muted">
        <Spinner /> Restoring your session…
      </p>
    </div>
  );
}
