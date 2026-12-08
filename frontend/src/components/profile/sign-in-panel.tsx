"use client";

/** How you sign in: username, last sign-in, and the password form opening in place. */
import { KeyRoundIcon } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Button } from "@/components/ui/button";
import { CLINIC_TIME_ZONE } from "@/lib/patients/format";

const WHEN = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});
const DAY = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: CLINIC_TIME_ZONE,
});

/** Node and browsers disagree on "pm"/"PM" and the space before it: settle it for hydration. */
const when = (iso: string) =>
  WHEN.format(new Date(iso))
    .replace(/\u202f/g, " ")
    .replace(/\b[AP]M\b/, (period) => period.toLowerCase());

export const memberSince = (iso: string) => DAY.format(new Date(iso));

export function SignInPanel() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const rows: [string, string, boolean?][] = [
    ["Username", user.username, true],
    ["Or use", user.email || "Add an email to sign in with it"],
    ["Last signed in", user.last_login ? when(user.last_login) : "Not recorded"],
  ];
  return (
    <section className="rounded-lg border border-line bg-card p-5 shadow-highlight">
      <h2 className="font-display text-xl text-ink-heading">Signing in</h2>
      <dl className="mt-2 divide-y divide-line-soft text-sm">
        {rows.map(([label, value, mono]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-4 py-2.5">
            <dt className="text-ink-muted">{label}</dt>
            <dd className={mono ? "font-mono text-[13px] text-ink-heading" : "break-all text-ink-heading"}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {open ? (
        <div className="mt-3 border-t border-line-soft pt-4">
          <ChangePasswordForm user={user} onDone={() => setOpen(false)} />
        </div>
      ) : (
        <Button variant="outline" className="mt-3" onClick={() => setOpen(true)}>
          <KeyRoundIcon aria-hidden /> Change password
        </Button>
      )}
    </section>
  );
}
