"use client";

/**
 * Sign in again without leaving the page. Screens with unsaved work (the case wizard) mount this: when
 * the session has ended (the refresh token expired, or the password was changed in another tab), the
 * API client asks here instead of sending the browser to /login, so queued changes stay in memory.
 * After signing in, `onRestored` resends them. Only the same account can continue; switching
 * accounts goes through the normal login page.
 */
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { api, isApiError, onSessionExpired } from "@/lib/api";

import { useAuth } from "./auth-provider";
import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";

export function SessionExpiredDialog({ onRestored }: { onRestored: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => onSessionExpired(() => setOpen(true)), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(
        "/api/auth/login/",
        { username_or_email: user.username, password },
        { skipAuthRefresh: true },
      );
      setOpen(false);
      setPassword("");
      onRestored();
    } catch (reason) {
      setError(isApiError(reason) ? reason.detail : "The server could not be reached.");
      setAttempt((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    // Full navigation on purpose (as in api.ts): no cached data from the ended session survives.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${next}`);
  };

  return (
    // Not dismissable: without a session nothing on the page can be saved.
    <Dialog open={open}>
      <DialogContent showCloseButton={false} onEscapeKeyDown={(event) => event.preventDefault()}>
        <form onSubmit={(event) => void submit(event)} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Sign in again to keep your changes</DialogTitle>
            <DialogDescription>
              Your session ended. Everything you typed is still on this page and is saved as soon as you sign
              in.
            </DialogDescription>
          </DialogHeader>
          <FormAlert message={error} attempt={attempt} />
          <div className="grid gap-2">
            <Label htmlFor="session-password">Password for {user.username}</Label>
            <PasswordInput
              id="session-password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={leave} disabled={busy}>
              Use another account
            </Button>
            <Button type="submit" loading={busy} disabled={!password}>
              Sign in and save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
