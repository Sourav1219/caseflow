"use client";

/**
 * useAuth(): the signed-in user, their role, and logout, for client components inside the app and
 * portal. The server layout passes the user it already verified; React Query keeps it fresh.
 * This only drives what the UI shows. Django enforces permissions.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import type { Me, Role } from "@/lib/auth/roles";

export interface Auth {
  user: Me;
  role: Role;
  logout: () => Promise<void>;
  loggingOut: boolean;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ initialUser, children }: { initialUser: Me; children: ReactNode }) {
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<Me>("/api/auth/me/"),
    initialData: initialUser,
    staleTime: 60_000,
  });

  const logout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await api.post("/api/auth/logout/");
    } catch {
      // The cookies are still there, so don't pretend the user is logged out.
      setLoggingOut(false);
      toast.error("Couldn't log out. Check your connection and try again.");
      return;
    }
    queryClient.clear();
    // A full navigation also throws away Next.js's cached pages from this session.
    window.location.replace("/login");
  }, [queryClient]);

  const value = useMemo(() => ({ user, role: user.role, logout, loggingOut }), [user, logout, loggingOut]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth() needs an <AuthProvider> above it.");
  return auth;
}
