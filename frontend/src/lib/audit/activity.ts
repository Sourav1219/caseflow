/**
 * Plain-English wording for audit entries, shared by the dashboard's activity summary
 * (GET /api/audit-logs/summary/) and the Audit log page: what an entry means ("opened a patient
 * record", "reset a staff password"), its kind (routine sign-ins and opened records, everyday work,
 * or worth a look), and how people are named ("You", "Dr. Mehta", "Pooja"). Which entries are worth a
 * look is decided in Django (`apps/audit/summary.py`, ATTENTION, also `?flagged=true`); keep the two
 * in step.
 */
import {
  ArchiveIcon,
  CalendarPlusIcon,
  DownloadIcon,
  FilePenLineIcon,
  KeyRoundIcon,
  LogInIcon,
  Settings2Icon,
  Trash2Icon,
  UserCogIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";

import type { components } from "@/types/api";

export type ActivitySummary = components["schemas"]["ActivitySummary"];
export type FlaggedEntry = components["schemas"]["FlaggedEntry"];
export type AuditEntry = components["schemas"]["AuditLog"];

/** session = signing in or out; read = opened a record; work = everyday change; attention = worth a look. */
export type EntryKind = "session" | "read" | "work" | "attention";

export interface Meaning {
  /** Same key = the same kind of thing (for folding repeats). */
  key: string;
  kind: EntryKind;
  /** "opened a patient record" */
  one: string;
  /** (3) => "opened 3 patient records" */
  many: (n: number) => string;
  icon?: LucideIcon;
}

interface Details {
  event?: string;
  fields?: string[];
  patient_id?: string;
  username?: string;
}

type Wording = Omit<Meaning, "key">;
const w = (kind: EntryKind, one: string, many: (n: number) => string, icon?: LucideIcon): Wording => ({
  kind,
  one,
  many,
  icon,
});

const BY_ACTION: Record<string, Wording> = {
  "LOGIN accounts.User": w("session", "signed in", (n) => `signed in ${n} times`, LogInIcon),
  "LOGOUT accounts.User": w("session", "signed out", (n) => `signed out ${n} times`),
  "VIEW patients.Patient": w("read", "opened a patient record", (n) => `opened ${n} patient records`),
  "VIEW cases.Visit": w("read", "opened case notes", (n) => `opened case notes ${n} times`),
  "VIEW documents.PatientDocument": w("read", "opened a document", (n) => `opened ${n} documents`),
  "VIEW prescriptions.Prescription": w("read", "opened a prescription", (n) => `opened ${n} prescriptions`),
  "CREATE cases.Visit": w("work", "started a case", (n) => `started ${n} cases`, FilePenLineIcon),
  "UPDATE cases.Visit": w(
    "work",
    "updated case notes",
    (n) => `updated case notes ${n} times`,
    FilePenLineIcon,
  ),
  "CREATE patients.Patient": w(
    "work",
    "registered a patient",
    (n) => `registered ${n} patients`,
    UserPlusIcon,
  ),
  "UPDATE patients.Patient": w(
    "work",
    "edited a patient's details",
    (n) => `edited patient details ${n} times`,
  ),
  "DELETE patients.Patient": w("attention", "deleted a patient", (n) => `deleted ${n} patients`, Trash2Icon),
  "CREATE appointments.Appointment": w(
    "work",
    "booked an appointment",
    (n) => `booked ${n} appointments`,
    CalendarPlusIcon,
  ),
  "UPDATE appointments.Appointment": w(
    "work",
    "changed an appointment",
    (n) => `changed ${n} appointments`,
    CalendarPlusIcon,
  ),
  "DELETE appointments.Appointment": w(
    "attention",
    "deleted an appointment",
    (n) => `deleted ${n} appointments`,
    Trash2Icon,
  ),
  "CREATE prescriptions.Prescription": w("work", "wrote a prescription", (n) => `wrote ${n} prescriptions`),
  "UPDATE prescriptions.Prescription": w(
    "work",
    "changed a prescription",
    (n) => `changed ${n} prescriptions`,
  ),
  "DELETE prescriptions.Prescription": w(
    "attention",
    "deleted a prescription",
    (n) => `deleted ${n} prescriptions`,
    Trash2Icon,
  ),
  "EXPORT prescriptions.Prescription": w(
    "attention",
    "downloaded a prescription",
    (n) => `downloaded ${n} prescriptions`,
    DownloadIcon,
  ),
  "CREATE documents.PatientDocument": w("work", "uploaded a document", (n) => `uploaded ${n} documents`),
  "DELETE documents.PatientDocument": w(
    "attention",
    "deleted a document",
    (n) => `deleted ${n} documents`,
    Trash2Icon,
  ),
  "EXPORT documents.PatientDocument": w(
    "attention",
    "downloaded a document",
    (n) => `downloaded ${n} documents`,
    DownloadIcon,
  ),
  "CREATE accounts.User": w(
    "attention",
    "added a staff account",
    (n) => `added ${n} staff accounts`,
    UserCogIcon,
  ),
  "UPDATE accounts.User": w(
    "attention",
    "changed a staff account",
    (n) => `changed ${n} staff accounts`,
    UserCogIcon,
  ),
  "DELETE accounts.User": w(
    "attention",
    "deleted a staff account",
    (n) => `deleted ${n} staff accounts`,
    Trash2Icon,
  ),
  "CREATE clinic.ClinicSettings": w(
    "attention",
    "changed the clinic settings",
    (n) => `changed the clinic settings ${n} times`,
    Settings2Icon,
  ),
  "UPDATE clinic.ClinicSettings": w(
    "attention",
    "changed the clinic settings",
    (n) => `changed the clinic settings ${n} times`,
    Settings2Icon,
  ),
};

/** Entries whose details say more than the action does. */
const BY_EVENT: Record<string, Wording> = {
  password_changed: w(
    "session",
    "changed their own password",
    (n) => `changed their own password ${n} times`,
    KeyRoundIcon,
  ),
  profile_updated: w("work", "updated their profile", (n) => `updated their profile ${n} times`, UserCogIcon),
  self_signup: w("work", "signed up for the portal", (n) => `signed up ${n} patients`, UserPlusIcon),
  password_reset: w("attention", "reset a staff password", (n) => `reset ${n} staff passwords`, KeyRoundIcon),
  portal_password_reset: w(
    "attention",
    "reset a patient's portal password",
    (n) => `reset ${n} portal passwords`,
    KeyRoundIcon,
  ),
  archived: w("attention", "archived a patient", (n) => `archived ${n} patients`, ArchiveIcon),
  restored: w("work", "restored a patient", (n) => `restored ${n} patients`),
  visits: w("read", "opened a patient's visits", (n) => `opened patients' visits ${n} times`),
  download: w("attention", "downloaded a document", (n) => `downloaded ${n} documents`, DownloadIcon),
};

const VERB: Record<string, string> = {
  VIEW: "opened",
  CREATE: "added",
  UPDATE: "changed",
  DELETE: "deleted",
  EXPORT: "downloaded",
};

/** What an entry means, in words. */
export function describeEntry(entry: { action: string; model_name: string; details?: unknown }): Meaning {
  const details = (entry.details ?? {}) as Details;
  if (details.event && BY_EVENT[details.event])
    return { key: `event:${details.event}`, ...BY_EVENT[details.event] };
  if (entry.model_name === "accounts.User" && details.fields?.includes("is_active"))
    return {
      key: "staff-active",
      ...w(
        "attention",
        "switched a staff account on or off",
        (n) => `switched staff accounts on or off ${n} times`,
        UserCogIcon,
      ),
    };
  const key = `${entry.action} ${entry.model_name}`;
  if (BY_ACTION[key]) return { key, ...BY_ACTION[key] };
  const thing =
    entry.model_name
      .split(".")
      .pop()
      ?.replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase() ?? "record";
  const kind: EntryKind =
    entry.action === "VIEW"
      ? "read"
      : entry.action === "DELETE" || entry.action === "EXPORT"
        ? "attention"
        : "work";
  const verb = VERB[entry.action] ?? entry.action.toLowerCase();
  return { key, kind, one: `${verb} a ${thing}`, many: (n) => `${verb} ${n} ${thing}s` };
}

/** What an entry was about: a patient code, or the username or patient ID named in its details. */
export function entryAbout(entry: { patient_code?: string | null; details?: unknown }): string | null {
  const details = (entry.details ?? {}) as Details;
  return entry.patient_code || details.patient_id || details.username || null;
}

/** For an entry worth a look: what happened, an icon, and what it was about. */
export function describeFlagged(entry: FlaggedEntry): {
  text: string;
  icon: LucideIcon;
  about: string | null;
} {
  const meaning = describeEntry(entry);
  return { text: meaning.one, icon: meaning.icon ?? Trash2Icon, about: entryAbout(entry) };
}

interface WhoFields {
  user: number | null;
  username?: string | null;
  name?: string | null;
  last_name?: string | null;
  role?: string | null;
}

/** "You", "Dr. Mehta", "Pooja", "Patient PCT-2026-0002" or "The system". */
export function personName(entry: WhoFields, me: number): string {
  if (entry.user === null) return "The system";
  if (entry.user === me) return "You";
  if (entry.role === "DOCTOR") return `Dr. ${entry.last_name || entry.name || entry.username}`;
  if (entry.role === "PATIENT") return `Patient ${entry.username}`;
  return (entry.name || entry.username || "Someone").split(" ")[0];
}

/** "Clinic admin", "Doctor", "Front desk", "Patient portal". */
export function roleName(role: string | null | undefined): string {
  return (
    { ADMIN: "Clinic admin", DOCTOR: "Doctor", RECEPTIONIST: "Front desk", PATIENT: "Patient portal" }[
      role ?? ""
    ] ?? ""
  );
}

/** "Patient record", "Case notes (visit)". */
export const RECORD_NAME: Record<string, string> = {
  "accounts.User": "User account",
  "patients.Patient": "Patient record",
  "cases.Visit": "Case notes (visit)",
  "appointments.Appointment": "Appointment",
  "prescriptions.Prescription": "Prescription",
  "documents.PatientDocument": "Document",
  "clinic.ClinicSettings": "Clinic settings",
};

/** "Chrome on macOS" from a browser's user-agent string. */
export function deviceName(userAgent: string): string {
  if (!userAgent) return "Unknown";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : /python|curl|httpie|okhttp/i.test(userAgent)
            ? "A script"
            : "A browser";
  const os = /iPhone|iPad/.test(userAgent)
    ? "iOS"
    : /Android/.test(userAgent)
      ? "Android"
      : /Mac OS X/.test(userAgent)
        ? "macOS"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

/** An entry's details as short lines: "Changed: status, completed at", "To: cancelled". */
export function detailLines(entry: Pick<AuditEntry, "details">): string[] {
  const details = (entry.details ?? {}) as Record<string, unknown>;
  const words = (text: string) => text.replace(/_/g, " ");
  return Object.entries(details).map(([key, value]) => {
    if (key === "fields" && Array.isArray(value))
      return `Changed: ${value.map((v) => words(String(v))).join(", ")}`;
    if (key === "event") return `Event: ${words(String(value))}`;
    if (key === "from" || key === "to")
      return `${key === "from" ? "From" : "To"}: ${words(String(value)).toLowerCase()}`;
    if (key === "by") return `Done by the ${String(value)}`;
    const label = words(key);
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`;
  });
}
