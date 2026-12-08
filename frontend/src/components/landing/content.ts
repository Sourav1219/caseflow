/**
 * Copy for the public pages, kept in one place. Every claim is a product fact (what the backend and
 * the role rules actually do): no testimonials, reviews or usage numbers.
 */
import { FOLLOW_UP_STEPS, ROS_SYSTEMS, WIZARD_STEPS } from "@/lib/visits/clinical";
import {
  CalendarCheckIcon,
  ClipboardListIcon,
  ConciergeBellIcon,
  FileTextIcon,
  ShieldCheckIcon,
  StethoscopeIcon,
  UserPlusIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
}

/** Landing sections reachable from the navbar (also the section element ids). */
export const NAV_ITEMS: NavItem[] = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How it works" },
  { id: "portals", label: "Portals" },
  { id: "faq", label: "FAQ" },
];

/** The case wizard's steps, in order, taken from the wizard itself so the public pages can't drift
 * from the product (audit L04: they said 12 steps while the wizard has 8). */
export const CASE_STEPS = WIZARD_STEPS.map((step) => step.title);
const STEP_COUNT = WIZARD_STEPS.length;
const FOLLOW_UP_COUNT = FOLLOW_UP_STEPS.length;

export interface Stat {
  value: number;
  suffix?: string;
  label: string;
  note: string;
  /** Full phrase for screen readers. */
  spoken: string;
}

export const STATS: Stat[] = [
  {
    value: STEP_COUNT,
    label: "step case history",
    note: "Vitals to plan, in the order a doctor thinks.",
    spoken: `${STEP_COUNT}-step case history`,
  },
  {
    value: 4,
    label: "portals",
    note: "Doctor, reception, patient and admin.",
    spoken: "4 portals",
  },
  {
    value: 1,
    label: "click PDF prescriptions",
    note: "Built on the server from the saved prescription.",
    spoken: "1-click PDF prescriptions",
  },
  {
    value: 100,
    suffix: "%",
    label: "role-checked",
    note: "Django checks the role on every request.",
    spoken: "100% role-checked",
  },
];

export interface Step {
  title: string;
  who: string;
  body: string;
  icon: LucideIcon;
}

export const STEPS: Step[] = [
  {
    title: "Register",
    who: "Reception",
    body: "The patient is registered once and gets an ID like PCT-2026-0042. Reception books the visit and records vitals at check-in.",
    icon: UserPlusIcon,
  },
  {
    title: "Take the case",
    who: "Doctor",
    body: `The doctor walks the ${STEP_COUNT}-step history: complaints, present illness, past and family history, review of systems and the examination.`,
    icon: ClipboardListIcon,
  },
  {
    title: "Prescribe",
    who: "Doctor",
    body: "Drugs come from the clinic's list or a saved template. One click turns the prescription into a print-ready PDF.",
    icon: FileTextIcon,
  },
  {
    title: "Follow up",
    who: "Doctor and patient",
    body: "A follow-up date links the next visit to this one, so progress on each complaint is easy to compare.",
    icon: CalendarCheckIcon,
  },
];

export type FeatureId = "wizard" | "body-map" | "timeline" | "pdf" | "queue" | "portal" | "audit" | "themes";

export interface Feature {
  id: FeatureId;
  title: string;
  summary: string;
  details: string[];
}

export const FEATURES: Feature[] = [
  {
    id: "wizard",
    title: `${STEP_COUNT}-step case wizard`,
    summary: "History taking in the order doctors think: complaints first, plan last.",
    details: [
      "Each section is saved separately, so a half-finished case is never lost.",
      `Review of systems covers ${ROS_SYSTEMS.length} body systems with positive and negative findings.`,
      `Follow-ups use a shorter ${FOLLOW_UP_COUNT}-step form that starts from the last visit's complaints.`,
      "A completed visit becomes read-only, so the record can't change afterwards.",
    ],
  },
  {
    id: "body-map",
    title: "Body map",
    summary: "Mark where it hurts on a front or back figure and grade the pain.",
    details: [
      "Each point stores the view, its position, a label and a pain score.",
      "Points stay with the visit, so the next one can be compared.",
    ],
  },
  {
    id: "timeline",
    title: "Visit timeline",
    summary: "Every visit, vitals reading and prescription for a patient on one line.",
    details: [
      "A follow-up links to the visit before it.",
      "Progress is tracked for each complaint: better, same or worse.",
    ],
  },
  {
    id: "pdf",
    title: "PDF prescriptions",
    summary: "One click builds a clean, print-ready PDF on the server.",
    details: [
      "The PDF is made from the saved prescription, so what prints is what was recorded.",
      "Doctors can save their usual prescriptions as templates.",
    ],
  },
  {
    id: "queue",
    title: "OPD queue",
    summary: "Today's appointments, check-ins and vitals at the front desk.",
    details: [
      "Checking a patient in opens a draft visit for the doctor.",
      "Statuses always show a word and an icon, never colour alone.",
    ],
  },
  {
    id: "portal",
    title: "Patient portal",
    summary: "Patients see their own visits, prescriptions and appointments.",
    details: ["Only their own records, never another patient's.", "Doctors' private notes are never shown."],
  },
  {
    id: "audit",
    title: "Audit log",
    summary: "Logins, record views and every change are logged with user, time and IP.",
    details: [
      "Admins can filter the log by user, patient, action and date.",
      "Views are logged too, not only edits.",
    ],
  },
  {
    id: "themes",
    title: "Light and dark",
    summary: "A calm paper-and-sage palette in both themes.",
    details: [
      "Every text colour pair passes WCAG AA contrast.",
      "Dark mode uses warm charcoal, with no bright blocks.",
    ],
  },
];

export interface Portal {
  role: string;
  icon: LucideIcon;
  tagline: string;
  can: [string, string, string];
}

export const PORTALS: Portal[] = [
  {
    role: "Doctor",
    icon: StethoscopeIcon,
    tagline: "Everything clinical.",
    can: [
      `Take the full ${STEP_COUNT}-step case history`,
      "Prescribe from templates and print PDFs",
      "Review past visits and private notes",
    ],
  },
  {
    role: "Reception",
    icon: ConciergeBellIcon,
    tagline: "The front desk, without clinical notes.",
    can: [
      "Register patients and book appointments",
      "Run the OPD queue and check patients in",
      "Record vitals before the consultation",
    ],
  },
  {
    role: "Patient",
    icon: UserRoundIcon,
    tagline: "Their own records, nothing else.",
    can: ["See their visits and prescriptions", "Download prescription PDFs", "Check upcoming appointments"],
  },
  {
    role: "Admin",
    icon: ShieldCheckIcon,
    tagline: "The clinic behind the clinic.",
    can: ["Manage staff accounts and roles", "Edit clinic settings", "Read analytics and the audit log"],
  },
];

export interface Tech {
  name: string;
  role: string;
}

export const TECH: Tech[] = [
  { name: "Django", role: "Backend" },
  { name: "Python", role: "Language" },
  { name: "PostgreSQL", role: "Database" },
  { name: "Next.js", role: "Frontend" },
  { name: "React", role: "Interface" },
  { name: "Tailwind CSS", role: "Styling" },
];

export interface Faq {
  question: string;
  answer: string;
}

export const FAQS: Faq[] = [
  {
    question: "How is patient data kept private?",
    answer:
      "Every request is checked in Django against the user's role, not just hidden in the interface. Login sessions live in httpOnly cookies, so the browser's scripts never see the tokens, and they are never kept in localStorage.",
  },
  {
    question: "Who can see what?",
    answer:
      "Doctors see everything clinical. Reception handles demographics, appointments, the queue and vitals, but never clinical notes. Patients see only their own records. Admins manage staff, clinic settings, analytics and the audit log.",
  },
  {
    question: "Can a patient read the doctor's private notes?",
    answer:
      "No. Private notes are returned only to doctors and admins. The API leaves them out for everyone else, so they can't be found by looking at the page either.",
  },
  {
    question: "How are prescriptions turned into PDFs?",
    answer:
      "The server builds the PDF from the saved prescription, so the printout always matches the record. Doctors can also save their usual prescriptions as templates.",
  },
  {
    question: "Where is the data stored?",
    answer:
      "In a PostgreSQL database on the clinic's server. Uploaded reports (PDF or images, up to 10 MB) are stored by the backend and can only be downloaded through permission-checked links.",
  },
  {
    question: "Can I use CaseFlow with real patients?",
    answer:
      "Not yet. CaseFlow is a college project and the demo runs on invented patients. It hasn't been certified as medical software, so please don't enter real patient records.",
  },
];
