/**
 * Sidebar / portal navigation per role. The top bar's title and breadcrumbs, and the placeholder
 * section pages, are generated from this too. Later phases add real pages at these paths.
 */
import {
  CalendarDaysIcon,
  ClipboardListIcon,
  FileTextIcon,
  FolderIcon,
  HomeIcon,
  LayoutDashboardIcon,
  ListOrderedIcon,
  NotebookPenIcon,
  PillIcon,
  ScrollTextIcon,
  SettingsIcon,
  UserCogIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { ROLE_HOME, type Role } from "@/lib/auth/roles";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** One line used by the placeholder page. */
  about: string;
}

/** Remembers whether the sidebar is collapsed (read by the server, written by the browser). */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

export const NAV: Record<Role, NavItem[]> = {
  DOCTOR: [
    { href: "/doctor", label: "Dashboard", icon: LayoutDashboardIcon, about: "Your day at a glance." },
    {
      href: "/doctor/queue",
      label: "Queue",
      icon: ListOrderedIcon,
      about: "Patients waiting for you today.",
    },
    {
      href: "/doctor/patients",
      label: "Patients",
      icon: UsersIcon,
      about: "Search and open patient records.",
    },
    {
      href: "/doctor/drafts",
      label: "Drafts",
      icon: NotebookPenIcon,
      about: "Visits you haven't completed.",
    },
    {
      href: "/doctor/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Your booked appointments.",
    },
  ],
  RECEPTIONIST: [
    {
      href: "/reception",
      label: "Dashboard",
      icon: LayoutDashboardIcon,
      about: "The front desk at a glance.",
    },
    {
      href: "/reception/queue",
      label: "Queue",
      icon: ListOrderedIcon,
      about: "Check patients in and record vitals.",
    },
    {
      href: "/reception/patients",
      label: "Patients",
      icon: UsersIcon,
      about: "Find and update patient details.",
    },
    {
      href: "/reception/new-patient",
      label: "New patient",
      icon: UserPlusIcon,
      about: "Register a new patient.",
    },
    {
      href: "/reception/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Book and reschedule.",
    },
  ],
  ADMIN: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon, about: "The clinic at a glance." },
    { href: "/admin/staff", label: "Staff", icon: UserCogIcon, about: "Doctor and receptionist accounts." },
    {
      href: "/admin/clinic-settings",
      label: "Clinic settings",
      icon: SettingsIcon,
      about: "Name, address and hours.",
    },
    {
      href: "/admin/audit-log",
      label: "Audit log",
      icon: ScrollTextIcon,
      about: "Who saw and changed what.",
    },
    { href: "/admin/patients", label: "Patients", icon: UsersIcon, about: "Read-only patient records." },
  ],
  PATIENT: [
    { href: "/portal", label: "Home", icon: HomeIcon, about: "Your health records." },
    { href: "/portal/visits", label: "Visits", icon: ClipboardListIcon, about: "Your past consultations." },
    {
      href: "/portal/prescriptions",
      label: "Prescriptions",
      icon: PillIcon,
      about: "What you were prescribed.",
    },
    { href: "/portal/documents", label: "Documents", icon: FolderIcon, about: "Reports and uploads." },
    {
      href: "/portal/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Upcoming and past visits.",
    },
    { href: "/portal/profile", label: "Profile", icon: UserRoundIcon, about: "Your contact details." },
  ],
};

/** Pages reachable from the user menu but not in the sidebar. */
const EXTRA_TITLES: Record<string, { label: string; icon: LucideIcon }> = {
  "/profile": { label: "Profile", icon: FileTextIcon },
};

/** The nav item for this path: the longest matching href ("/doctor" only matches itself). */
export function activeItem(role: Role, pathname: string): NavItem | undefined {
  const home = ROLE_HOME[role];
  return NAV[role]
    .filter((item) => pathname === item.href || (item.href !== home && pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function pageTitle(role: Role, pathname: string): string {
  return activeItem(role, pathname)?.label ?? EXTRA_TITLES[pathname]?.label ?? "CaseFlow";
}

/** Slugs of the one-level section pages under a role's home (for generateStaticParams). */
export function sectionSlugs(role: Role): string[] {
  return NAV[role].slice(1).map((item) => item.href.slice(ROLE_HOME[role].length + 1));
}

export function sectionItem(role: Role, slug: string): NavItem | undefined {
  return NAV[role].find((item) => item.href === `${ROLE_HOME[role]}/${slug}`);
}
