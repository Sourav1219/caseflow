"use client";

/**
 * "Back to your dashboard" for the /403 and not-found screens: the signed-in user's home, or the
 * public home page when nobody is signed in. Checked in the browser (renewing an expired session
 * first) so that the not-found page stays static and doesn't make every route dynamic.
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { Button } from "@/components/ui/button";
import { refreshSession } from "@/lib/api";
import { ROLE_HOME, type Me } from "@/lib/auth/roles";

async function currentUser(): Promise<Me | null> {
  // Plain fetch: api.get would redirect to /login, and a signed-out visitor may stay here.
  const read = () => fetch("/api/auth/me/", { credentials: "include" });
  try {
    let res = await read();
    if (res.status === 401 && (await refreshSession())) res = await read();
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

export function DashboardLink() {
  const [user, setUser] = useState<Me | null>(null);

  useEffect(() => {
    let live = true;
    void currentUser().then((found) => {
      if (live) setUser(found);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Button asChild size="lg">
      <Link href={user ? ROLE_HOME[user.role] : "/"}>
        {user ? "Back to your dashboard" : "Back to the home page"} <ArrowIcon />
      </Link>
    </Button>
  );
}
