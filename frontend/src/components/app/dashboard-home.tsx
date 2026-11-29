"use client";

/**
 * Dashboard home for every role: greeting by time of day, today's date (clinic time, Asia/Kolkata)
 * and stat cards that stay as skeletons until real numbers arrive (Phase 12).
 */
import {
  CalendarDaysIcon,
  ClipboardListIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  ListOrderedIcon,
  NotebookPenIcon,
  PillIcon,
  ScrollTextIcon,
  UserCheckIcon,
  UserCogIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/hooks/use-mounted";
import type { Me, Role } from "@/lib/auth/roles";

const CLINIC_TIME_ZONE = "Asia/Kolkata";

const STATS: Record<Role, { label: string; icon: LucideIcon }[]> = {
  DOCTOR: [
    { label: "Waiting now", icon: ClockIcon },
    { label: "Seen today", icon: UserCheckIcon },
    { label: "Open drafts", icon: NotebookPenIcon },
    { label: "Follow-ups due", icon: CalendarDaysIcon },
  ],
  RECEPTIONIST: [
    { label: "Appointments today", icon: CalendarDaysIcon },
    { label: "In the queue", icon: ListOrderedIcon },
    { label: "Checked in", icon: UserCheckIcon },
    { label: "New patients this week", icon: UsersIcon },
  ],
  ADMIN: [
    { label: "Active staff", icon: UserCogIcon },
    { label: "Registered patients", icon: UsersIcon },
    { label: "Visits this month", icon: ClipboardListIcon },
    { label: "Audit events today", icon: ScrollTextIcon },
  ],
  PATIENT: [
    { label: "Next appointment", icon: CalendarDaysIcon },
    { label: "Past visits", icon: ClipboardListIcon },
    { label: "Prescriptions", icon: PillIcon },
    { label: "Documents", icon: FolderIcon },
  ],
};

function greetingFor(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: CLINIC_TIME_ZONE,
    }).format(now),
  );
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Dr. Mehta" for doctors, the first name otherwise. */
function addressAs(user: Me): string {
  const parts = user.full_name.replace(/^dr\.?\s+/i, "").split(/\s+/);
  if (user.role === "DOCTOR") return `Dr. ${parts[parts.length - 1]}`;
  return parts[0];
}

export function DashboardHome() {
  const { user, role } = useAuth();
  // Time is only known in the browser: the server render shows placeholders, so markup matches.
  const mounted = useMounted();
  const now = mounted ? new Date() : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {now ? (
            <p className="text-sm text-ink-muted">
              {new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: CLINIC_TIME_ZONE }).format(
                now,
              )}
            </p>
          ) : (
            <Skeleton className="h-5 w-48" />
          )}
          <h2 className="mt-1 font-display text-3xl sm:text-4xl">
            {now ? greetingFor(now) : "Hello"}, {addressAs(user)}
          </h2>
        </div>
        {user.patient_id ? (
          <Badge variant="secondary" className="font-mono">
            {user.patient_id}
          </Badge>
        ) : user.doctor_profile ? (
          <Badge variant="secondary">
            <FileTextIcon /> {user.doctor_profile.qualification}
          </Badge>
        ) : null}
      </div>

      <section aria-labelledby="stats-title" className="space-y-3">
        <h3 id="stats-title" className="sr-only">
          Summary (loading in a later update)
        </h3>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATS[role].map((stat) => (
            <li key={stat.label}>
              <Card className="h-full">
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-ink-muted">{stat.label}</p>
                    <span
                      aria-hidden
                      className="grid size-8 place-items-center rounded-md bg-accent-soft text-accent-text"
                    >
                      <stat.icon className="size-4" />
                    </span>
                  </div>
                  <Skeleton className="h-9 w-20" aria-hidden />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        <p className="text-xs text-ink-muted">Live numbers arrive in a later update.</p>
      </section>
    </div>
  );
}
