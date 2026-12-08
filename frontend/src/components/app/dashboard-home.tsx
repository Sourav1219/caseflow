"use client";

/**
 * Dashboard home for the staff roles: TodayBanner (greeting by time of day, today's date in clinic time
 * Asia/Kolkata, three live figures from today's queue, the role's main actions, the role's drawing), three
 * live cards (one main, two small), and for the admin and doctors the analytics panel. Layout, actions
 * and cards differ per role (ROLE_DASHBOARDS). The patient portal has its own home.
 */
import { ListOrderedIcon, PlusIcon, ScrollTextIcon, UserCogIcon, UserPlusIcon } from "lucide-react";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import { AnalyticsPanel } from "@/components/analytics/analytics-panel";
import { useQueue } from "@/components/appointments/use-booking";
import { useAuth } from "@/components/auth/auth-provider";
import { ActivitySummary } from "@/components/dashboard/activity-summary";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import {
  ClinicSummary,
  DraftsList,
  NewPatients,
  StaffSummary,
  UpcomingAppointments,
  WaitingList,
} from "@/components/dashboard/live-cards";
import { EucalyptusArt, LavenderArt } from "@/components/dashboard/banner-art";
import {
  BANNER_ART_CLASS,
  TodayBanner,
  type BannerFigure,
  type BannerLink,
} from "@/components/dashboard/today-banner";
import { useMounted } from "@/hooks/use-mounted";
import { presetRange, useOverview } from "@/lib/analytics/types";
import { ROLE_HOME, type Me, type Role } from "@/lib/auth/roles";
import { CLINIC_TIME_ZONE } from "@/lib/patients/format";

export { CLINIC_TIME_ZONE };

interface CardConfig {
  title: string;
  link?: { label: string; href: string };
  /** The card's live contents (each fetches its own data). */
  content: ReactNode;
}

type FigureKey = "seen" | "waiting" | "booked" | "arrived" | "staff";

interface RoleDashboard {
  /** Shown after the date in the eyebrow. */
  tag: (user: Me) => string;
  context: string;
  figures: (Omit<BannerFigure, "value"> & { key: FigureKey })[];
  action: BannerLink;
  secondary: BannerLink;
  /** The banner's drawing; the sage sprig when a role has none yet. */
  art?: ReactNode;
  main: CardConfig;
  side: [CardConfig, CardConfig];
  /** Clinic analytics (admin) or the doctor's own numbers, below the cards. */
  analytics: boolean;
}

const ROLE_DASHBOARDS: Record<Exclude<Role, "PATIENT">, RoleDashboard> = {
  DOCTOR: {
    tag: (user) => user.doctor_profile?.qualification ?? "Doctor",
    context: "Your queue, unfinished case notes and upcoming bookings, all in one place.",
    figures: [
      { key: "seen", label: "Seen today", tone: "done" },
      { key: "waiting", label: "Waiting", tone: "waiting" },
      { key: "booked", label: "To come", tone: "booked" },
    ],
    action: { label: "Open your queue", href: "/doctor/queue" },
    secondary: { label: "New patient", href: "/doctor/new-patient", icon: <PlusIcon /> },
    art: <EucalyptusArt className={BANNER_ART_CLASS} />,
    main: { title: "Up next", link: { label: "Full queue", href: "/doctor/queue" }, content: null },
    side: [
      { title: "Drafts to finish", link: { label: "All", href: "/doctor/drafts" }, content: <DraftsList /> },
      {
        title: "Your next bookings",
        link: { label: "All", href: "/doctor/appointments" },
        content: <UpcomingAppointments mine />,
      },
    ],
    analytics: true,
  },
  RECEPTIONIST: {
    tag: () => "Front desk",
    context: "Today's bookings, the waiting room and new registrations.",
    figures: [
      { key: "arrived", label: "Checked in", tone: "done" },
      { key: "waiting", label: "Waiting", tone: "waiting" },
      { key: "booked", label: "Still to come", tone: "booked" },
    ],
    action: { label: "Register a patient", href: "/reception/new-patient", icon: <UserPlusIcon /> },
    secondary: { label: "Open the queue", href: "/reception/queue", icon: <ListOrderedIcon /> },
    art: <LavenderArt className={BANNER_ART_CLASS} />,
    main: {
      title: "Upcoming appointments",
      link: { label: "All appointments", href: "/reception/appointments" },
      content: <UpcomingAppointments />,
    },
    side: [
      { title: "Waiting room", link: { label: "Queue", href: "/reception/queue" }, content: null },
      {
        title: "New this week",
        link: { label: "Patients", href: "/reception/patients" },
        content: <NewPatients />,
      },
    ],
    analytics: false,
  },
  ADMIN: {
    tag: () => "Clinic admin",
    context: "Staff, settings, how the clinic is doing and who did what.",
    figures: [
      { key: "seen", label: "Seen today", tone: "done" },
      { key: "waiting", label: "Waiting now", tone: "waiting" },
      { key: "staff", label: "Active staff" },
    ],
    action: { label: "Manage staff", href: "/admin/staff", icon: <UserCogIcon /> },
    secondary: { label: "Audit log", href: "/admin/audit-log", icon: <ScrollTextIcon /> },
    main: {
      title: "Recent activity",
      link: { label: "Audit log", href: "/admin/audit-log" },
      content: <ActivitySummary />,
    },
    side: [
      { title: "Staff", link: { label: "Manage", href: "/admin/staff" }, content: <StaffSummary /> },
      {
        title: "Clinic settings",
        link: { label: "Edit", href: "/admin/clinic-settings" },
        content: <ClinicSummary />,
      },
    ],
    analytics: true,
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
  const staffRole = role === "PATIENT" ? "RECEPTIONIST" : role; // patients have their own portal home
  const config = ROLE_DASHBOARDS[staffRole];
  // A doctor's queue is their own (the server narrows it); reception and admin see everyone.
  const queue = useQueue();
  // Same cache entry as the analytics panel's default period, so it is fetched once.
  const overview = useOverview(presetRange(30), config.analytics);

  const entries = queue.data;
  // From the counts, not the lists: the admin gets counts only (Django leaves the lists empty).
  const figure = (key: FigureKey): number | null => {
    if (key === "staff") return overview.data?.totals.active_staff ?? null;
    if (!entries) return null;
    const { counts } = entries;
    if (key === "seen") return counts.done;
    if (key === "waiting") return counts.waiting;
    if (key === "booked") return counts.booked;
    return counts.waiting + counts.in_consultation + counts.done;
  };
  const patientHref = (id: number) => `${ROLE_HOME[role]}/patients/${id}`;
  const waiting = (
    <WaitingList
      entries={[...(entries?.in_consultation ?? []), ...(entries?.waiting ?? [])]}
      pending={queue.isPending}
      error={queue.error}
      patientHref={patientHref}
    />
  );
  const fill = (card: CardConfig): CardConfig => ({ ...card, content: card.content ?? waiting });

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
              <span>{config.tag(user)}</span>
            </>
          }
          greeting={`${now ? greetingFor(now) : "Hello"}, ${addressAs(user)}`}
          context={config.context}
          figures={config.figures.map(({ key, ...rest }) => ({ ...rest, value: figure(key) }))}
          note={
            queue.isError ? "Today's numbers couldn't be loaded." : "Today's queue, updated every 15 seconds."
          }
          action={config.action}
          secondary={config.secondary}
          art={config.art}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <DashboardCard {...fill(config.main)} className="lg:col-span-2 lg:min-h-80" />
          <div className="flex flex-col gap-5">
            {config.side.map((card) => (
              <DashboardCard key={card.title} {...fill(card)} follow className="min-h-fit flex-auto" />
            ))}
          </div>
        </div>

        {config.analytics ? <AnalyticsPanel /> : null}
      </div>
    </MotionConfig>
  );
}
