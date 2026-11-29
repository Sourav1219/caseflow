"use client";

/** The patient's own data from /api/portal/ (the server only ever returns their own records). */
import { useQuery } from "@tanstack/react-query";

import { api, type ApiError } from "@/lib/api";
import type { PortalAppointment, PortalDoctor } from "@/lib/appointments/booking";
import type { components } from "@/types/api";

type Schemas = components["schemas"];
export type PortalProfile = Schemas["PortalProfile"];
export type PortalVisit = Schemas["PortalVisit"];
export type PortalPrescription = Schemas["PortalPrescription"];
export type PortalDocument = Schemas["PortalDocument"];

const portal = <T>(key: string, path: string) =>
  function usePortalData() {
    return useQuery<T, ApiError>({ queryKey: ["portal", key], queryFn: () => api.get<T>(path) });
  };

export const usePortalProfile = portal<PortalProfile>("me", "/api/portal/me/");
export const usePortalVisits = portal<PortalVisit[]>("visits", "/api/portal/visits/");
export const usePortalPrescriptions = portal<PortalPrescription[]>(
  "prescriptions",
  "/api/portal/prescriptions/",
);
export const usePortalDocuments = portal<PortalDocument[]>("documents", "/api/portal/documents/");
export const usePortalAppointments = portal<PortalAppointment[]>("appointments", "/api/portal/appointments/");
export const usePortalDoctors = portal<PortalDoctor[]>("doctors", "/api/portal/doctors/");

/** Friendlier words than the clinic's for a patient's own appointment. */
export const PATIENT_STATUS: Record<PortalAppointment["status"], string> = {
  REQUESTED: "Waiting for the clinic to confirm",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  IN_CONSULTATION: "With the doctor",
  COMPLETED: "Done",
  CANCELLED: "Cancelled",
  NO_SHOW: "Missed",
};

/** Still ahead: requested, confirmed or checked in, today or later. */
export const isUpcoming = (a: PortalAppointment, today: string) =>
  a.date >= today && ["REQUESTED", "CONFIRMED", "CHECKED_IN"].includes(a.status);

/** When an appointment starts, read as clinic time (the clinic is in India: +05:30). */
export const startsAt = (a: PortalAppointment) => new Date(`${a.date}T${a.start_time.slice(0, 8)}+05:30`);
