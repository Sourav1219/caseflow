/**
 * Sample numbers for the analytics redesign lab (dev only): a believable month for a two-doctor
 * general-medicine clinic open Monday to Saturday. Deterministic, so screenshots stay comparable.
 */
import { addDays, format, getISODay, parseISO } from "date-fns";

import type { AnalyticsView, DayCount } from "@/components/analytics/view";

/** Small seeded PRNG (mulberry32) so the sample month is the same on every render. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEEKDAY_LOAD = [1.5, 1.0, 0.6, 1.1, 0.9, 1.6, 0]; // Mon … Sun (closed)

function month(to: string, days: number): DayCount[] {
  const random = seeded(42);
  const end = parseISO(to);
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(end, index - days + 1);
    const load = WEEKDAY_LOAD[getISODay(day) - 1];
    const visits = load === 0 ? 0 : Math.max(0, Math.round(load * 2.4 + (random() - 0.45) * 3));
    const followUp = Math.round(visits * (0.25 + random() * 0.25));
    return {
      date: format(day, "yyyy-MM-dd"),
      visits,
      new: visits - followUp,
      follow_up: followUp,
      new_patients: Math.round((visits - followUp) * 0.35),
    };
  });
}

export function sampleView(scope: "clinic" | "doctor" = "clinic", days = 30): AnalyticsView {
  const today = "2026-11-30";
  const per_day = month(today, days);
  const visits = per_day.reduce((sum, day) => sum + day.visits, 0);
  const followUps = per_day.reduce((sum, day) => sum + day.follow_up, 0);
  return {
    scope,
    range: { from: per_day[0].date, to: today, days },
    today,
    totals: {
      patients: 47,
      new_patients: 16,
      first_time_patients: 14,
      visits,
      follow_up_rate: followUps / visits,
      no_show_rate: 0.062,
      avg_consultation_minutes: 12.6,
    },
    previous: {
      patients: 41,
      new_patients: 19,
      first_time_patients: 17,
      visits: visits - 9,
      follow_up_rate: 0.31,
      no_show_rate: 0.081,
      avg_consultation_minutes: 13.4,
    },
    per_day,
    top_complaints: [
      { label: "Fever", count: 11 },
      { label: "Cough", count: 9 },
      { label: "Headache", count: 7 },
      { label: "Burning in upper abdomen", count: 6 },
      { label: "Knee pain", count: 5 },
      { label: "Body ache", count: 4 },
      { label: "Giddiness", count: 3 },
      { label: "Blocked nose", count: 3 },
    ],
    previous_complaints: [
      { label: "Fever", count: 7 },
      { label: "Cough", count: 10 },
      { label: "Headache", count: 7 },
      { label: "Knee pain", count: 6 },
      { label: "Body ache", count: 2 },
      { label: "Giddiness", count: 4 },
    ],
    top_diagnoses: [
      { label: "Acute upper respiratory infection", count: 10 },
      { label: "Essential hypertension", count: 8 },
      { label: "Type 2 diabetes mellitus", count: 7 },
      { label: "Gastro-oesophageal reflux disease", count: 5 },
      { label: "Viral fever", count: 5 },
      { label: "Osteoarthritis of knee", count: 4 },
      { label: "Tension-type headache", count: 3 },
      { label: "Allergic rhinitis", count: 2 },
    ],
    previous_diagnoses: [
      { label: "Essential hypertension", count: 9 },
      { label: "Acute upper respiratory infection", count: 6 },
      { label: "Type 2 diabetes mellitus", count: 7 },
      { label: "Viral fever", count: 3 },
      { label: "Osteoarthritis of knee", count: 5 },
      { label: "Allergic rhinitis", count: 2 },
    ],
    // Complaint and diagnosis on the same visits; null = "other" on that side.
    complaint_links: [
      { complaint: "Fever", diagnosis: "Viral fever", count: 5 },
      { complaint: "Fever", diagnosis: "Acute upper respiratory infection", count: 4 },
      { complaint: "Fever", diagnosis: null, count: 2 },
      { complaint: "Cough", diagnosis: "Acute upper respiratory infection", count: 6 },
      { complaint: "Cough", diagnosis: "Allergic rhinitis", count: 2 },
      { complaint: "Cough", diagnosis: null, count: 1 },
      { complaint: "Headache", diagnosis: "Tension-type headache", count: 3 },
      { complaint: "Headache", diagnosis: "Essential hypertension", count: 3 },
      { complaint: "Headache", diagnosis: null, count: 1 },
      { complaint: "Burning in upper abdomen", diagnosis: "Gastro-oesophageal reflux disease", count: 5 },
      { complaint: "Burning in upper abdomen", diagnosis: null, count: 1 },
      { complaint: "Knee pain", diagnosis: "Osteoarthritis of knee", count: 4 },
      { complaint: "Knee pain", diagnosis: null, count: 1 },
      { complaint: null, diagnosis: "Essential hypertension", count: 5 },
      { complaint: null, diagnosis: "Type 2 diabetes mellitus", count: 7 },
      { complaint: null, diagnosis: null, count: 3 },
    ],
    age_gender: [
      { band: "0–12", counts: { MALE: 3, FEMALE: 2, OTHER: 0 } },
      { band: "13–17", counts: { MALE: 1, FEMALE: 2, OTHER: 0 } },
      { band: "18–40", counts: { MALE: 7, FEMALE: 8, OTHER: 1 } },
      { band: "41–60", counts: { MALE: 6, FEMALE: 5, OTHER: 0 } },
      { band: "60+", counts: { MALE: 7, FEMALE: 4, OTHER: 1 } },
    ],
    per_doctor: [
      {
        doctor: 2,
        name: "Dr. Kavya Iyer",
        visits: Math.round(visits * 0.58),
        patients: 28,
        follow_up_rate: 0.36,
        avg_consultation_minutes: 11.8,
      },
      {
        doctor: 1,
        name: "Dr. Rohan Mehta",
        visits: visits - Math.round(visits * 0.58),
        patients: 21,
        follow_up_rate: 0.29,
        avg_consultation_minutes: 13.9,
      },
    ],
    open_weekdays: [0, 1, 2, 3, 4, 5],
    bookings: { attended: 106, missed: 7 },
    previous_bookings: { attended: 98, missed: 9 },
    slot_minutes: 15,
  };
}
