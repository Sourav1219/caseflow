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
    /** Register and edit demographics. */
    canRegister: role === "DOCTOR" || role === "RECEPTIONIST",
    /** Past conditions, surgeries, medications and the rest of the medical history. */
    canSeeHistory: role === "DOCTOR" || role === "ADMIN",
    canEditHistory: role === "DOCTOR",
    /** Open the case wizard for this patient (today's draft or a new one). */
    canStartCase: role === "DOCTOR",
    canResetPortalPassword: role === "RECEPTIONIST" || role === "ADMIN",
  };
}
