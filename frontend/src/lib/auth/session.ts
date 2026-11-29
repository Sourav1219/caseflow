/**
 * Server-only: who is signed in for this request. Calls Django's /api/auth/me/ with the visitor's
 * access cookie. Wrapped in React `cache`, so nested layouts share one call per request.
 */
import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import type { Me } from "./roles";

export type Session =
  | { status: "ok"; user: Me }
  /** No usable access token, but a refresh cookie exists: the browser can renew it. */
  | { status: "expired" }
  | { status: "anonymous" }
  /** Django couldn't be reached or failed. */
  | { status: "unavailable" };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

export const getSession = cache(async (): Promise<Session> => {
  const store = await cookies();
  const access = store.get("access")?.value;
  const signedOut: Session = store.has("refresh") ? { status: "expired" } : { status: "anonymous" };
  if (!access) return signedOut;

  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/me/`, {
      headers: { Accept: "application/json", Cookie: `access=${access}` },
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return signedOut;
    if (!res.ok) return { status: "unavailable" };
    return { status: "ok", user: (await res.json()) as Me };
  } catch {
    return { status: "unavailable" };
  }
});
