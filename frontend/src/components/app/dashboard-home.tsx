"use client";

/**
 * Dashboard home for every role: TodayBanner (greeting by time of day, today's date in clinic time
 * Asia/Kolkata, three figures, the role's main actions, the sage sprig) and three cards below — one
 * main card and two small ones. Layout, actions and cards differ per role (ROLE_DASHBOARDS).
 * Figures and card contents are placeholders until live data arrives (Phase 12): figures show "–" and
 * cards say what they will show.
 */
import {
  CalendarDaysIcon,
  FolderIcon,
  HourglassIcon,
  ListOrderedIcon,
  NotebookPenIcon,
  PillIcon,
  PlusIcon,
  ScrollTextIcon,
  SettingsIcon,
  UserCogIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";
import { MotionConfig } from "motion/react";

import { useAuth } from "@/components/auth/auth-provider";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { TodayBanner, type BannerFigure, type BannerLink } from "@/components/dashboard/today-banner";
import { useMounted } from "@/hooks/use-mounted";
import type { Me, Role } from "@/lib/auth/roles";

export const CLINIC_TIME_ZONE = "Asia/Kolkata";

interface CardConfig {
  title: string;
  icon: LucideIcon;
  placeholder: string;
  link?: { label: string; href: string };
}

interface RoleDashboard {
  /** Shown after the date in the eyebrow. */
  tag: (user: Me) => string;
  context: string;
  figures: Omit<BannerFigure, "value">[];
  action: BannerLink;
  secondary: BannerLink;
  main: CardConfig;
  side: [CardConfig, CardConfig];
}

const ROLE_DASHBOARDS: Record<Role, RoleDashboard> = {
  DOCTOR: {
    tag: (user) => user.doctor_profile?.qualification ?? "Doctor",
    context: "Your queue, unfinished case notes and follow-ups, all in one place.",
    figures: [
      { label: "Seen", tone: "done" },
      { label: "Waiting", tone: "waiting" },
      { label: "To come", tone: "booked" },
    ],
    action: { label: "Open your queue", href: "/doctor/queue" },
    secondary: { label: "New patient", href: "/doctor/new-patient", icon: <PlusIcon /> },
    main: {
      title: "Up next",
      icon: ListOrderedIcon,
      placeholder: "Patients checked in for you will line up here, next one first.",
      link: { label: "Full queue", href: "/doctor/queue" },
    },
    side: [
      {
        title: "Drafts to finish",
        icon: NotebookPenIcon,
        placeholder: "Case notes you started but haven't completed.",
        link: { label: "All", href: "/doctor/drafts" },
      },
      {
        title: "Follow-ups this week",
        icon: CalendarDaysIcon,
        placeholder: "Patients due back over the next seven days.",
        link: { label: "All", href: "/doctor/appointments" },
      },
    ],
  },
  RECEPTIONIST: {
    tag: () => "Front desk",
    context: "Today's bookings, the waiting room and new registrations.",
    figures: [
      { label: "Checked in", tone: "done" },
      { label: "Waiting", tone: "waiting" },
      { label: "Booked", tone: "booked" },
    ],
    action: { label: "Register a patient", href: "/reception/new-patient", icon: <UserPlusIcon /> },
    secondary: { label: "Open the queue", href: "/reception/queue", icon: <ListOrderedIcon /> },
    main: {
      title: "Today's appointments",
      icon: CalendarDaysIcon,
      placeholder: "Every booking for today, in time order, with check-in in one tap.",
      link: { label: "All appointments", href: "/reception/appointments" },
    },
    side: [
      {
        title: "Waiting room",
        icon: HourglassIcon,
        placeholder: "Who is waiting and for how long.",
        link: { label: "Queue", href: "/reception/queue" },
      },
      {
        title: "New this week",
        icon: UserPlusIcon,
        placeholder: "Patients registered over the last seven days.",
        link: { label: "Patients", href: "/reception/patients" },
      },
    ],
  },
  ADMIN: {
    tag: () => "Clinic admin",
    context: "Staff, settings and who did what across the clinic.",
    figures: [{ label: "Visits today" }, { label: "Patients" }, { label: "Active staff" }],
    action: { label: "Manage staff", href: "/admin/staff", icon: <UserCogIcon /> },
    secondary: { label: "Audit log", href: "/admin/audit-log", icon: <ScrollTextIcon /> },
    main: {
      title: "Recent activity",
      icon: ScrollTextIcon,
      placeholder: "Sign-ins, record views and changes, newest first.",
      link: { label: "Audit log", href: "/admin/audit-log" },
    },
    side: [
      {
        title: "Staff",
        icon: UserCogIcon,
        placeholder: "Doctor and receptionist accounts, and who is active.",
        link: { label: "Manage", href: "/admin/staff" },
      },
      {
        title: "Clinic settings",
        icon: SettingsIcon,
        placeholder: "Clinic name, address and opening hours.",
        link: { label: "Edit", href: "/admin/clinic-settings" },
      },
    ],
  },
  PATIENT: {
    tag: (user) => user.patient_id ?? "Patient",
    context: "Your visits, prescriptions and reports from the clinic.",
    figures: [{ label: "Visits" }, { label: "Prescriptions" }, { label: "Documents" }],
    action: { label: "My visits", href: "/portal/visits" },
    secondary: { label: "Appointments", href: "/portal/appointments", icon: <CalendarDaysIcon /> },
    main: {
      title: "Your next appointment",
      icon: CalendarDaysIcon,
      placeholder: "Your next booking with the clinic will show here.",
      link: { label: "All appointments", href: "/portal/appointments" },
    },
    side: [
      {
        title: "Prescriptions",
        icon: PillIcon,
        placeholder: "Medicines from your latest visits.",
        link: { label: "All", href: "/portal/prescriptions" },
      },
      {
        title: "Documents",
        icon: FolderIcon,
        placeholder: "Reports and files shared with you.",
        link: { label: "All", href: "/portal/documents" },
      },
    ],
  },
};

export function greetingFor(now: Date): string {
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
export function addressAs(user: Me): string {
  const parts = user.full_name.replace(/^dr\.?\s+/i, "").split(/\s+/);
  if (user.role === "DOCTOR") return `Dr. ${parts[parts.length - 1]}`;
  return parts[0];
}

export function DashboardHome() {
  const { user, role } = useAuth();
  // Time is only known in the browser: the server render leaves the date out, so markup matches.
  const mounted = useMounted();
  const now = mounted ? new Date() : null;
  const config = ROLE_DASHBOARDS[role];

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <TodayBanner
          eyebrow={
            <>
              {now ? (
                <span>
                  {new Intl.DateTimeFormat("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: CLINIC_TIME_ZONE,
                  }).format(now)}
                </span>
              ) : null}
              {now ? <span aria-hidden>·</span> : null}
              <span className={role === "PATIENT" ? "font-mono tracking-normal" : undefined}>
                {config.tag(user)}
              </span>
            </>
          }
          greeting={`${now ? greetingFor(now) : "Hello"}, ${addressAs(user)}`}
          context={config.context}
          figures={config.figures.map((figure) => ({ ...figure, value: null }))}
          note="Live numbers arrive in a later update."
          action={config.action}
          secondary={config.secondary}
        />

        <div className="grid gap-5 lg:grid-cols-3">
          <DashboardCard {...config.main} className="lg:col-span-2 lg:min-h-80" />
          <div className="flex flex-col gap-5">
            {config.side.map((card) => (
              <DashboardCard key={card.title} {...card} follow className="flex-1" />
            ))}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
