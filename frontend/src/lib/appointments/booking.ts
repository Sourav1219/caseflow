/** Appointment shapes, statuses and the date/time helpers the booking screens share. */
import { addDays as addDaysToDate, format, parseISO } from "date-fns";

import { api, type QueryParams } from "@/lib/api";
import type { Paginated } from "@/lib/patients/types";
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type Appointment = Schemas["Appointment"];
export type AppointmentStatus = Schemas["AppointmentStatusEnum"];
export type Slot = Schemas["Slot"];
export type Queue = Schemas["Queue"];
export type QueueEntry = Schemas["QueueEntry"];
export type Doctor = Schemas["DoctorList"];
export type PortalAppointment = Schemas["PortalAppointment"];
export type PortalDoctor = Schemas["PortalDoctor"];

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  REQUESTED: "To confirm",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Waiting",
  IN_CONSULTATION: "With doctor",
  COMPLETED: "Done",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
};

export const STATUS_VARIANT = {
  REQUESTED: "warning",
  CONFIRMED: "default",
  CHECKED_IN: "alert",
  IN_CONSULTATION: "success",
  COMPLETED: "done",
  CANCELLED: "outline",
  NO_SHOW: "outline",
} as const satisfies Record<AppointmentStatus, string>;

/** Mirrors TRANSITIONS in backend apps/appointments/services.py (the server decides). */
export const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  REQUESTED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_CONSULTATION", "CANCELLED", "NO_SHOW"],
  IN_CONSULTATION: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "10:15:00" -> "10:15" */
export const hhmm = (time: string | null | undefined) => (time ? time.slice(0, 5) : "");

/** Minutes since midnight of "HH:MM[:SS]". */
export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;

/** Dates are YYYY-MM-DD strings (clinic days, no time zone involved). */
export const addDays = (iso: string, days: number) =>
  format(addDaysToDate(parseISO(iso), days), "yyyy-MM-dd");
/** 0 = Monday ... 6 = Sunday, like the backend. */
export const weekdayOf = (iso: string) => (parseISO(iso).getDay() + 6) % 7;
export const mondayOf = (iso: string) => addDays(iso, -weekdayOf(iso));
export const dayLabel = (iso: string, pattern = "EEE d MMM") => format(parseISO(iso), pattern);

/** Every page of a paginated list (the API caps a page at 100). */
export async function fetchAll<T>(path: string, params: QueryParams): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page += 1) {
    const data = await api.get<Paginated<T>>(path, { params: { ...params, page, page_size: 100 } });
    rows.push(...data.results);
    if (!data.next) return rows;
  }
}

/** Save a fetched file with a name (object URL, released straight after). */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
