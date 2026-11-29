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
  /** Has its own page, so the placeholder route doesn't generate it. */
  built?: boolean;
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
      built: true,
    },
    {
      href: "/doctor/patients",
      label: "Patients",
      icon: UsersIcon,
      about: "Search and open patient records.",
      built: true,
    },
    {
      href: "/doctor/drafts",
      label: "Drafts",
      icon: NotebookPenIcon,
      about: "Visits you haven't completed.",
      built: true,
    },
    {
      href: "/doctor/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Your booked appointments.",
      built: true,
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
      built: true,
    },
    {
      href: "/reception/patients",
      label: "Patients",
      icon: UsersIcon,
      about: "Find and update patient details.",
      built: true,
    },
    {
      href: "/reception/new-patient",
      label: "New patient",
      icon: UserPlusIcon,
      about: "Register a new patient.",
      built: true,
    },
    {
      href: "/reception/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Book and reschedule.",
      built: true,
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
    {
      href: "/admin/patients",
      label: "Patients",
      icon: UsersIcon,
      about: "Read-only patient records.",
      built: true,
    },
  ],
  PATIENT: [
    { href: "/portal", label: "Home", icon: HomeIcon, about: "Your health records." },
    {
      href: "/portal/visits",
      label: "Visits",
      icon: ClipboardListIcon,
      about: "Your past consultations.",
      built: true,
    },
    {
      href: "/portal/prescriptions",
      label: "Prescriptions",
      icon: PillIcon,
      about: "What you were prescribed.",
      built: true,
    },
    {
      href: "/portal/documents",
      label: "Documents",
      icon: FolderIcon,
      about: "Reports and uploads.",
      built: true,
    },
    {
      href: "/portal/appointments",
      label: "Appointments",
      icon: CalendarDaysIcon,
      about: "Upcoming and past visits.",
      built: true,
    },
    {
      href: "/portal/profile",
      label: "Profile",
      icon: UserRoundIcon,
      about: "Your contact details.",
      built: true,
    },
  ],
};

/** Pages reachable from the user menu but not in the sidebar. */
const EXTRA_TITLES: Record<string, { label: string; icon: LucideIcon }> = {
  "/profile": { label: "Profile", icon: FileTextIcon },
  "/doctor/new-patient": { label: "New patient", icon: UserPlusIcon },
  "/portal/book": { label: "Book appointment", icon: CalendarDaysIcon },
};

/** Pages that live outside the sidebar's sections, matched by pattern. */
const PATTERN_TITLES: { pattern: RegExp; label: string }[] = [
  { pattern: /^\/doctor\/visits\/\d+$/, label: "Case" },
  { pattern: /^\/admin\/visits\/\d+$/, label: "Visit" },
];

/** The nav item for this path: the longest matching href ("/doctor" only matches itself). */
export function activeItem(role: Role, pathname: string): NavItem | undefined {
  const home = ROLE_HOME[role];
  return NAV[role]
    .filter((item) => pathname === item.href || (item.href !== home && pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** The last breadcrumb for pages below a nav item, e.g. /patients/12 or /patients/12/edit. */
export function subPageTitle(role: Role, pathname: string): string | undefined {
  const item = activeItem(role, pathname);
  if (!item || item.href === pathname) return undefined;
  if (/\/\d+\/edit$/.test(pathname)) return "Edit";
  if (/\/\d+\/compare$/.test(pathname)) return "Compare";
  return /\/\d+$/.test(pathname) ? "Profile" : undefined;
}

export function pageTitle(role: Role, pathname: string): string {
  return (
    activeItem(role, pathname)?.label ??
    EXTRA_TITLES[pathname]?.label ??
    PATTERN_TITLES.find((entry) => entry.pattern.test(pathname))?.label ??
    "CaseFlow"
  );
}

/** Slugs of the one-level section pages under a role's home (for generateStaticParams). */
export function sectionSlugs(role: Role): string[] {
  return NAV[role]
    .slice(1)
    .filter((item) => !item.built)
    .map((item) => item.href.slice(ROLE_HOME[role].length + 1));
}

export function sectionItem(role: Role, slug: string): NavItem | undefined {
  return NAV[role].find((item) => item.href === `${ROLE_HOME[role]}/${slug}`);
}
