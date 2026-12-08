"use client";

/** Data for the appointment and queue screens (staff). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, type ApiError } from "@/lib/api";
import {
  fetchAll,
  STATUS_LABEL,
  type Appointment,
  type AppointmentStatus,
  type Doctor,
  type Queue,
  type Slot,
} from "@/lib/appointments/booking";
import type { ClinicSettings } from "@/lib/patients/types";

export function useDoctors() {
  return useQuery<Doctor[], ApiError>({
    queryKey: ["doctors"],
    queryFn: () => api.get<Doctor[]>("/api/doctors/"),
    staleTime: 5 * 60_000,
  });
}

export function useClinic() {
  return useQuery<ClinicSettings, ApiError>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get<ClinicSettings>("/api/clinic-settings/"),
    staleTime: 5 * 60_000,
  });
}

/** Bookings between two days (inclusive), cancelled ones included (callers filter). */
export function useAppointments(from: string, to: string) {
  return useQuery<Appointment[], ApiError>({
    queryKey: ["appointments", from, to],
    queryFn: () => fetchAll<Appointment>("/api/appointments/", { date_after: from, date_before: to }),
  });
}

/** Portal requests still waiting for the clinic, from today on. */
export function useRequested(today: string) {
  return useQuery<Appointment[], ApiError>({
    queryKey: ["appointments", "requested", today],
    queryFn: () => fetchAll<Appointment>("/api/appointments/", { status: "REQUESTED", date_after: today }),
    refetchInterval: 60_000,
  });
}

export function useSlots(doctor: number | undefined, date: string, path = "/api/appointments/slots/") {
  return useQuery<Slot[], ApiError>({
    queryKey: ["slots", path, doctor, date],
    enabled: Boolean(doctor && date),
    queryFn: () => api.get<Slot[]>(path, { params: { doctor, date } }),
  });
}

export function useQueue(doctor?: number) {
  return useQuery<Queue, ApiError>({
    queryKey: ["queue", doctor ?? "all"],
    queryFn: () => api.get<Queue>("/api/queue/today/", { params: { doctor } }),
    refetchInterval: 15_000,
  });
}

/** Everything that shows bookings, so a change appears on every screen at once. */
export function useRefreshBookings() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [["appointments"], ["queue"], ["slots"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useMoveAppointment() {
  const refresh = useRefreshBookings();
  return useMutation<Appointment, ApiError, { id: number; to: AppointmentStatus }>({
    mutationFn: ({ id, to }) => api.post<Appointment>(`/api/appointments/${id}/transition/`, { to }),
    onSuccess: (appointment) => {
      void refresh();
      toast.success(
        `${appointment.patient_name}: ${STATUS_LABEL[appointment.status ?? "CONFIRMED"].toLowerCase()}.`,
      );
    },
    onError: (error) => toast.error(error.fieldError("to") ?? error.detail),
  });
}

/** Move a booking to another free slot of the same doctor (the server keeps it one slot long). */
export function useReschedule() {
  const refresh = useRefreshBookings();
  return useMutation<Appointment, ApiError, { id: number; date: string; start_time: string }>({
    mutationFn: ({ id, ...body }) => api.patch<Appointment>(`/api/appointments/${id}/`, body),
    onSuccess: (appointment) => {
      void refresh();
      toast.success(`${appointment.patient_name}: moved to ${appointment.start_time?.slice(0, 5)}.`);
    },
    onError: (error) =>
      toast.error(error.fieldError("start_time") ?? error.fieldError("date") ?? error.detail),
  });
}
