"use client";

/**
 * What the signed-in role can do on the patient screens, and where those screens live.
 * This only decides what to show; Django enforces every one of these.
 */
import { useAuth } from "@/components/auth/auth-provider";
import { ROLE_HOME } from "@/lib/auth/roles";

export function usePatientAccess() {
  const { role } = useAuth();
  const home = ROLE_HOME[role];
  return {
    role,
    list: `${home}/patients`,
    profile: (id: number | string) => `${home}/patients/${id}`,
    edit: (id: number | string) => `${home}/patients/${id}/edit`,
    newPatient: `${home}/new-patient`,
    /** A visit's record (a doctor's drafts open in the wizard at the same address). */
    visit: (id: number | string) => `${home}/visits/${id}`,
    compare: (patientId: number, a: number, b: number) =>
      `${home}/patients/${patientId}/compare?a=${a}&b=${b}`,
    /** Register and edit demographics (the admin too, without the medical fields). */
    canRegister: role === "DOCTOR" || role === "RECEPTIONIST" || role === "ADMIN",
    /**
     * Any medical data: allergies, blood group, vitals, visit dates, documents. The admin runs the
     * clinic but never sees these (Django leaves them out of the admin's responses).
     */
    canSeeMedical: role !== "ADMIN",
    /** Past conditions, surgeries, medications and the rest of the medical history. */
    canSeeHistory: role === "DOCTOR",
    canEditHistory: role === "DOCTOR",
    /** Past visits and their clinical notes. */
    canSeeVisits: role === "DOCTOR",
    /** Archive, restore and permanently delete patient records. */
    canManageRecords: role === "ADMIN",
    /** Open the case wizard for this patient (today's draft or a new one). */
    canStartCase: role === "DOCTOR",
    canResetPortalPassword: role === "RECEPTIONIST" || role === "ADMIN",
  };
}
