"use client";

/** Staff profile: what /api/auth/me/ knows about the signed-in user (read-only for now). */
import Link from "next/link";

import { useAuth } from "@/components/auth/auth-provider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { initials } from "@/components/shell/user-menu";
import { ROLE_LABEL } from "@/lib/auth/roles";

export function ProfileDetails() {
  const { user, role } = useAuth();
  const rows: [string, string][] = [
    ["Username", user.username],
    ["Email", user.email || "Not set"],
    ["Role", ROLE_LABEL[role]],
  ];
  if (user.doctor_profile) {
    rows.push(
      ["Qualification", user.doctor_profile.qualification],
      ["Specialization", user.doctor_profile.specialization || "Not set"],
      ["Registration number", user.doctor_profile.registration_number],
    );
  }

  return (
    <Card className="max-w-xl">
      <CardContent className="space-y-6">
        <div className="flex items-center gap-4">
          <Avatar size="lg">
            <AvatarFallback>{initials(user.full_name)}</AvatarFallback>
          </Avatar>
          <h2 className="font-display text-2xl">{user.full_name}</h2>
        </div>
        <dl className="divide-y divide-line-soft text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
        <Button asChild variant="outline">
          <Link href="/change-password">Change password</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
