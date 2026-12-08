import { getISODay, parseISO } from "date-fns";

import type { Overview } from "@/lib/analytics/types";

/**
 * The shape the redesigned analytics pieces read. It is the API's Overview plus what the redesign
 * adds: the previous period's totals and top lists (for "vs previous" deltas), patients by age band
 * split by gender (for the dot register), the clinic's open weekdays and slot length.
 */
export interface DayCount {
  /** Clinic date, yyyy-MM-dd. */
  date: string;
  visits: number;
  /** Visits of type NEW: a new problem, not necessarily a new patient. */
  new: number;
  follow_up: number;
  /** Clinic: patients registered that day. Doctor: patients first seen by this doctor that day. */
  new_patients: number;
}

export interface Totals {
  patients: number;
  /** Clinic: registered in the period. Doctor: first seen by this doctor in the period. */
  new_patients: number;
  /** Patients seen with no completed visit before the period (with this doctor, for a doctor). */
  first_time_patients: number;
  visits: number;
  follow_up_rate: number;
  no_show_rate: number;
  avg_consultation_minutes: number | null;
}

export interface TopRow {
  label: string;
  count: number;
}

/** A chief complaint and a diagnosis recorded on the same visits; null = "other" on that side. */
export interface ComplaintLink {
  complaint: string | null;
  diagnosis: string | null;
  count: number;
}

export type Gender = "MALE" | "FEMALE" | "OTHER";

export interface AgeGenderRow {
  band: string;
  counts: Record<Gender, number>;
}

export interface DoctorRow {
  doctor: number;
  name: string;
  visits: number;
  patients: number;
  follow_up_rate: number;
  avg_consultation_minutes: number | null;
}

export interface AnalyticsView {
  scope: "clinic" | "doctor";
  range: { from: string; to: string; days: number };
  totals: Totals;
  previous: Totals;
  per_day: DayCount[];
  top_complaints: TopRow[];
  top_diagnoses: TopRow[];
  previous_complaints: TopRow[];
  previous_diagnoses: TopRow[];
  complaint_links: ComplaintLink[];
  age_gender: AgeGenderRow[];
  per_doctor: DoctorRow[];
  /** 0 = Monday … 6 = Sunday. */
  open_weekdays: number[];
  slot_minutes: number;
  today: string;
  /** Bookings that ended in the period: attended vs missed (no-show), for the bookings tally. */
  bookings?: { attended: number; missed: number };
  previous_bookings?: { attended: number; missed: number };
}

/** Map GET /api/analytics/overview/ onto the view the analytics pieces read. */
export function toAnalyticsView(overview: Overview, today: string): AnalyticsView {
  const { totals } = overview;
  return {
    scope: overview.scope,
    range: { from: overview.range.from, to: overview.range.to, days: overview.per_day.length },
    today,
    totals: {
      patients: totals.patients,
      new_patients: totals.new_patients,
      first_time_patients: totals.first_time_patients,
      visits: totals.visits,
      follow_up_rate: totals.follow_up_rate,
      no_show_rate: totals.no_show_rate,
      avg_consultation_minutes: totals.avg_consultation_minutes,
    },
    previous: overview.previous,
    per_day: overview.per_day,
    top_complaints: overview.top_complaints,
    top_diagnoses: overview.top_diagnoses,
    previous_complaints: overview.previous_top_complaints,
    previous_diagnoses: overview.previous_top_diagnoses,
    complaint_links: overview.complaint_links,
    age_gender: overview.age_gender,
    per_doctor: overview.per_doctor,
    open_weekdays: overview.clinic.working_days,
    slot_minutes: overview.clinic.slot_minutes,
  };
}

/** Sum days into Monday-to-Sunday weeks (each bucket dated by its first day in the period). */
export function weeklyBuckets(days: DayCount[]): DayCount[] {
  const weeks: DayCount[] = [];
  for (const day of days) {
    const last = weeks.at(-1);
    const monday = getISODay(parseISO(day.date)) === 1;
    if (!last || monday) {
      weeks.push({ ...day });
    } else {
      last.visits += day.visits;
      last.new += day.new;
      last.follow_up += day.follow_up;
      last.new_patients += day.new_patients;
    }
  }
  return weeks;
}
