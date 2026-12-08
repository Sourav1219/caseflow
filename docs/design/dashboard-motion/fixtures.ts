import { sampleView } from "@/app/ui/lab/analytics/fixture";
import { addDays } from "@/lib/appointments/booking";
import { clinicToday } from "@/lib/patients/format";
import type { Me } from "@/lib/auth/roles";

export type StaffRole = "ADMIN" | "DOCTOR" | "RECEPTIONIST";
export const demoUsers = {
  ADMIN: { id: 1, role: "ADMIN", username: "anita", full_name: "Anita Rao" },
  DOCTOR: {
    id: 2,
    role: "DOCTOR",
    username: "dr_shah",
    full_name: "Dr. Mira Shah",
    doctor_profile: { qualification: "General medicine" },
  },
  RECEPTIONIST: { id: 3, role: "RECEPTIONIST", username: "nisha", full_name: "Nisha Sen" },
} as unknown as Record<StaffRole, Me>;
const names = ["Aarav Patil", "Diya Nair", "Meera Dev", "Riya Das", "Nikhil Joshi", "Tara Roy"];
const doctors = ["Dr. Mira Shah", "Dr. Kabir Sen"];
const code = (id: number) => "PCT-2026-" + String(id + 41).padStart(4, "0");
const recent = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const entry = (id: number, status: string) => ({
  id: id + 1,
  patient: id + 1,
  patient_name: names[id % names.length],
  patient_code: code(id),
  doctor_name: doctors[id % doctors.length],
  token_number: id + 1,
  status,
  waiting_since: recent(5 + id * 4),
  vitals_done: id % 2 === 0,
});
export const queueFor = (role: StaffRole) => ({
  waiting: Array.from({ length: role === "DOCTOR" ? 2 : 4 }, (_, id) => entry(id, "CHECKED_IN")),
  booked: Array.from({ length: role === "DOCTOR" ? 3 : 7 }, (_, id) => entry(id, "CONFIRMED")),
  in_consultation: [entry(5, "IN_CONSULTATION")],
  done: Array.from({ length: role === "DOCTOR" ? 6 : 12 }, (_, id) => entry(id, "COMPLETED")),
});

const page = (results: unknown[], count = results.length) => ({
  count,
  next: null,
  previous: null,
  results,
});
const clinicHours = {
  name: "Neem Grove Clinic",
  open_time: "09:00",
  close_time: "17:00",
  slot_minutes: 15,
  working_days: [0, 1, 2, 3, 4, 5],
};

function analytics(role: StaffRole, params?: Record<string, unknown>) {
  const from = String(params?.from ?? addDays(clinicToday(), -29));
  const to = String(params?.to ?? clinicToday());
  const days = Math.max(
    1,
    Math.min(366, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1),
  );
  const sample = sampleView(role === "DOCTOR" ? "doctor" : "clinic", days);
  const factor = ((role === "DOCTOR" ? 0.55 : 1) * days) / 30;
  const per_day = sample.per_day.map((day, index) => {
    const date = addDays(to, index + 1 - days);
    const closed = new Date(date + "T12:00:00Z").getUTCDay() === 0;
    return {
      ...day,
      date,
      visits: closed ? 0 : day.visits,
      new: closed ? 0 : day.new,
      follow_up: closed ? 0 : day.follow_up,
    };
  });
  const visits = per_day.reduce((count, day) => count + day.visits, 0);
  const totals = {
    ...sample.totals,
    visits,
    patients: Math.min(visits, Math.round(sample.totals.patients * factor)),
    new_patients: Math.min(visits, Math.round(sample.totals.new_patients * factor)),
    active_staff: 5,
  };
  return {
    scope: sample.scope,
    range: { from, to },
    previous_range: { from: addDays(from, -days), to: addDays(from, -1) },
    totals,
    previous: {
      ...sample.previous,
      visits: Math.max(0, visits - 7),
      patients: Math.round(sample.previous.patients * factor),
      new_patients: Math.round(sample.previous.new_patients * factor),
    },
    per_day,
    top_complaints: sample.top_complaints,
    top_diagnoses: sample.top_diagnoses,
    previous_top_complaints: sample.previous_complaints,
    previous_top_diagnoses: sample.previous_diagnoses,
    age_gender: sample.age_gender.map((row) => ({
      ...row,
      counts: {
        MALE: Math.round(row.counts.MALE * factor),
        FEMALE: Math.round(row.counts.FEMALE * factor),
        OTHER: Math.round(row.counts.OTHER * factor),
      },
    })),
    per_doctor:
      role === "DOCTOR"
        ? []
        : sample.per_doctor.map((row) => ({
            ...row,
            visits: Math.round((row.visits / sample.totals.visits) * visits),
            patients: Math.round(row.patients * factor),
          })),
    clinic: clinicHours,
  };
}

export function demoData(role: StaffRole, path: string, params?: Record<string, unknown>) {
  switch (path) {
    case "/api/auth/me/":
      return demoUsers[role];
    case "/api/queue/today/":
      return queueFor(role);
    case "/api/analytics/overview/":
      return analytics(role, params);
    case "/api/clinic-settings/":
      return clinicHours;
    case "/api/staff/":
      return page(
        ["DOCTOR", "DOCTOR", "DOCTOR", "RECEPTIONIST", "RECEPTIONIST", "DOCTOR"].map((role, index) => ({
          role,
          is_active: index !== 5,
        })),
      );
    case "/api/audit-logs/":
      return page(
        ["UPDATE", "CREATE", "LOGIN", "VIEW", "UPDATE"].map((action, id) => ({
          id,
          username: id % 2 ? "nisha" : "anita",
          action,
          model_name: [
            "clinic.ClinicSettings",
            "patients.Patient",
            "",
            "patients.Patient",
            "accounts.User",
          ][id],
          patient_code: id === 1 || id === 3 ? code(id) : "",
          timestamp: recent(id * 23),
        })),
      );
    case "/api/appointments/":
      return page(
        names.slice(0, 4).map((patient_name, id) => ({
          ...entry(id, id === 1 ? "REQUESTED" : "CONFIRMED"),
          patient_name,
          date: clinicToday(),
          start_time: ["10:00", "10:30", "11:00", "11:15"][id],
        })),
      );
    case "/api/patients/":
      return page(
        names
          .slice(1, 4)
          .map((full_name, id) => ({
            id: id + 1,
            full_name,
            patient_id: code(id),
            created_at: recent(80),
          })),
        9,
      );
    case "/api/visits/drafts/":
      return [0, 1].map((id) => ({
        id: id + 1,
        patient: { full_name: names[id], patient_id: code(id) },
        created_at: recent(130),
        visit_type: id ? "FOLLOW_UP" : "NEW",
      }));
    default:
      throw new Error("Missing preview data for " + path);
  }
}
