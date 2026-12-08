/**
 * Sample clinic for the dashboard lab (dev only): a believable month for a two-doctor general-medicine
 * clinic open Monday to Saturday, 09:00 to 20:00, 15-minute slots, with the clock fixed at 11:42 on
 * Monday 30 November so "today" has patients in every state. Deterministic (seeded), so screenshots
 * stay comparable. Admin-safe: bookings carry token numbers and doctors, never patient names or
 * reasons; month figures are counts only.
 */
import { addDays, format, getISODay, parseISO } from "date-fns";

export const TODAY = "2026-11-30";
/** Minutes after midnight on the sample clock (11:42). */
export const NOW = 11 * 60 + 42;
export const OPEN = 9 * 60;
export const CLOSE = 20 * 60;
export const SPAN = CLOSE - OPEN;
export const SLOT = 15;
/** 0 = Monday … 6 = Sunday. */
export const OPEN_WEEKDAYS = [0, 1, 2, 3, 4, 5];

export interface Doctor {
  name: string;
  short: string;
  initials: string;
  /** Shifts as [start, end] minutes after midnight. */
  shifts: [number, number][];
  avgConsult: number;
}

export const DOCTORS: Doctor[] = [
  {
    name: "Dr. Kavya Iyer",
    short: "Dr. Iyer",
    initials: "KI",
    shifts: [
      [9 * 60, 14 * 60],
      [17 * 60, 20 * 60],
    ],
    avgConsult: 13.2,
  },
  {
    name: "Dr. Rohan Mehta",
    short: "Dr. Mehta",
    initials: "RM",
    shifts: [[11 * 60, 19 * 60]],
    avgConsult: 16.4,
  },
];

/** Where a booking is in the patient's day; the tube's fill level follows it. */
export type TubeState = "booked" | "waiting" | "with" | "seen" | "missed";

export const STATE_LABEL: Record<TubeState, string> = {
  booked: "Still to come",
  waiting: "Waiting",
  with: "With a doctor",
  seen: "Seen",
  missed: "Missed",
};

export interface Booking {
  id: string;
  token: number;
  /** Minutes after midnight. */
  start: number;
  doctor: 0 | 1;
  state: TubeState;
  walkIn: boolean;
  /** Minutes waited so far (waiting and with-a-doctor only). */
  waited: number | null;
}

export interface Day {
  date: string;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  open: boolean;
  today: boolean;
  bookings: Booking[];
  seen: number;
  missed: number;
}

/** Small seeded PRNG (mulberry32). */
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

const LOAD = [1.3, 1.0, 0.7, 1.05, 0.9, 1.35, 0]; // Mon … Sun

function slotsIn(shifts: [number, number][]): number[] {
  const slots: number[] = [];
  for (const [from, to] of shifts) for (let t = from; t + SLOT <= to; t += SLOT) slots.push(t);
  return slots;
}

function buildDays(): Day[] {
  const random = seeded(7);
  const end = parseISO(TODAY);
  return Array.from({ length: 30 }, (_, index) => {
    const date = addDays(end, index - 29);
    const iso = format(date, "yyyy-MM-dd");
    const weekday = getISODay(date) - 1;
    const today = iso === TODAY;
    const open = OPEN_WEEKDAYS.includes(weekday);
    const raw: Omit<Booking, "token" | "id" | "state" | "waited">[] = [];
    if (today) {
      // Today is written out, so the sample morning has patients in every state at 11:42.
      const hm = (h: number, m: number) => h * 60 + m;
      const iyer = [hm(9, 0), hm(9, 15), hm(9, 45), hm(10, 0), hm(10, 30), hm(10, 45), hm(11, 0), hm(11, 15)];
      const iyerLater = [
        hm(11, 45),
        hm(12, 15),
        hm(12, 45),
        hm(13, 30),
        hm(17, 0),
        hm(17, 30),
        hm(18, 15),
        hm(19, 0),
      ];
      const mehta = [hm(11, 0), hm(11, 15), hm(11, 30), hm(12, 0), hm(12, 30), hm(13, 15), hm(14, 30)];
      const mehtaLater = [hm(15, 45), hm(16, 30), hm(17, 15), hm(18, 0), hm(18, 45)];
      for (const start of [...iyer, ...iyerLater]) raw.push({ start, doctor: 0, walkIn: false });
      for (const start of [...mehta, ...mehtaLater]) raw.push({ start, doctor: 1, walkIn: false });
      raw.push({ start: hm(11, 25), doctor: 0, walkIn: true });
      raw.push({ start: hm(11, 38), doctor: 1, walkIn: true });
    } else if (open) {
      DOCTORS.forEach((doctor, d) => {
        const slots = slotsIn(doctor.shifts);
        const count = Math.round((4 + random() * 3) * LOAD[weekday]);
        const picked = new Set<number>();
        while (picked.size < Math.min(count, slots.length))
          picked.add(slots[Math.floor(random() * slots.length)]);
        for (const start of picked) raw.push({ start, doctor: d as 0 | 1, walkIn: false });
      });
    }
    raw.sort((a, b) => a.start - b.start || a.doctor - b.doctor);
    // Today: each doctor has seen their bookings up to about half an hour ago, is with the next
    // patient who has arrived, and the rest who have arrived wait.
    const SEEN_UNTIL = [NOW - 40, NOW - 25];
    const withDoctor = new Set<number>();
    const bookings: Booking[] = raw.map((booking, i) => {
      let state: TubeState;
      if (!today) state = random() < 0.07 ? "missed" : "seen";
      else if (!booking.walkIn && booking.start < SEEN_UNTIL[booking.doctor]) state = "seen";
      else if (!booking.walkIn && booking.start <= NOW && !withDoctor.has(booking.doctor)) {
        withDoctor.add(booking.doctor);
        state = "with";
      } else if (booking.start <= NOW + 5) state = "waiting";
      else state = "booked";
      return {
        ...booking,
        id: `${iso}-${i}`,
        token: i + 1,
        state,
        waited: state === "waiting" || state === "with" ? Math.max(2, NOW - booking.start) : null,
      };
    });
    return {
      date: iso,
      weekday,
      open,
      today,
      bookings,
      seen: bookings.filter((b) => b.state === "seen").length,
      missed: bookings.filter((b) => b.state === "missed").length,
    };
  });
}

export const DAYS: Day[] = buildDays();
export const TODAY_DAY = DAYS[DAYS.length - 1];

export function countStates(bookings: Booking[]): Record<TubeState, number> {
  const counts: Record<TubeState, number> = { booked: 0, waiting: 0, with: 0, seen: 0, missed: 0 };
  for (const booking of bookings) counts[booking.state] += 1;
  return counts;
}

/** The last seven days (this week so far, Sunday included). */
export const WEEK = DAYS.slice(-7);

function sum(days: Day[], pick: (day: Day) => number) {
  return days.reduce((total, day) => total + pick(day), 0);
}

const pastDays = DAYS.slice(0, -1);
const visits = sum(DAYS, (day) => day.seen);
const missed = sum(pastDays, (day) => day.missed);
const patients = Math.round(visits * 0.74);
const firstTime = Math.round(patients * 0.38);

function share(total: number, weights: [string, number][]) {
  const rows = weights.map(([label, weight]) => ({ label, count: Math.round(total * weight) }));
  const rest = total - rows.reduce((acc, row) => acc + row.count, 0);
  return { rows, other: Math.max(0, rest) };
}

const busiest = DAYS.reduce((best, day) => (day.seen > best.seen ? day : best), DAYS[0]);
const weekBusiest = WEEK.reduce((best, day) => (day.seen > best.seen ? day : best), WEEK[0]);

export const MONTH = {
  label: "November",
  previousLabel: "October",
  visits,
  previousVisits: visits - 14,
  patients,
  firstTime,
  returning: patients - firstTime,
  missed,
  missedRate: missed / (missed + sum(pastDays, (day) => day.seen)),
  busiest,
  weekSeen: sum(WEEK, (day) => day.seen),
  weekBusiest,
  openDays: DAYS.filter((day) => day.open).length,
  complaints: share(visits, [
    ["Fever", 0.17],
    ["Cough", 0.13],
    ["Headache", 0.1],
    ["Body ache", 0.08],
    ["Burning in upper abdomen", 0.07],
    ["Knee pain", 0.06],
  ]),
  diagnoses: share(visits, [
    ["Viral fever", 0.15],
    ["Upper respiratory tract infection", 0.12],
    ["Essential hypertension", 0.1],
    ["Type 2 diabetes", 0.08],
    ["Gastro-oesophageal reflux", 0.07],
    ["Tension-type headache", 0.05],
  ]),
  /** Patients seen by age band, by gender. */
  ages: (() => {
    const bands: [string, number][] = [
      ["0–12", 0.08],
      ["13–17", 0.05],
      ["18–40", 0.27],
      ["41–60", 0.33],
      ["60+", 0.27],
    ];
    return bands.map(([band, weight], i) => {
      const count = Math.round(patients * weight);
      const female = Math.round(count * (i === 4 ? 0.58 : 0.52));
      const other = i === 2 ? 1 : 0;
      return { band, female, male: count - female - other, other };
    });
  })(),
  doctors: DOCTORS.map((doctor, d) => ({
    ...doctor,
    visits: sum(DAYS, (day) => day.bookings.filter((b) => b.doctor === d && b.state === "seen").length),
  })),
};

export const STAFF = [
  { name: "Dr. Kavya Iyer", role: "Doctor", initials: "KI", shifts: DOCTORS[0].shifts },
  { name: "Dr. Rohan Mehta", role: "Doctor", initials: "RM", shifts: DOCTORS[1].shifts },
  {
    name: "Pooja Nair",
    role: "Front desk",
    initials: "PN",
    shifts: [[9 * 60, 15 * 60]] as [number, number][],
  },
  {
    name: "Imran Shaikh",
    role: "Front desk",
    initials: "IS",
    shifts: [[14 * 60, 20 * 60]] as [number, number][],
  },
];

export const CLINIC = {
  name: "CaseFlow Family Clinic",
  hours: "9 am to 8 pm",
  slot: SLOT,
};

export type ActivityKind = "checkin" | "patient" | "booking" | "signin" | "settings" | "consult";

export const ACTIVITY: { ago: number; who: string; text: string; kind: ActivityKind }[] = [
  { ago: 3, who: "Pooja", text: "checked in token 12 for Dr. Iyer", kind: "checkin" },
  { ago: 11, who: "Dr. Mehta", text: "closed a consultation", kind: "consult" },
  { ago: 26, who: "Pooja", text: "registered a new patient, PCT-2026-0141", kind: "patient" },
  { ago: 48, who: "Pooja", text: "booked three appointments for tomorrow", kind: "booking" },
  { ago: 80, who: "Dr. Mehta", text: "signed in", kind: "signin" },
  { ago: 155, who: "You", text: "changed Saturday's closing time to 8 pm", kind: "settings" },
  { ago: 162, who: "Dr. Iyer", text: "signed in", kind: "signin" },
];

/** "11:42", "9 am" style labels. */
export function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
}

/** "2 pm", "11:30 am": for shift times. */
export function timeOfDay(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

export function hourLabel(hour: number): string {
  if (hour === 12) return "12 pm";
  if (hour === 9 || hour === 20) return hour > 12 ? `${hour - 12} pm` : `${hour} am`;
  return String(((hour + 11) % 12) + 1);
}

export function ago(minutes: number): string {
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60 ? `${minutes % 60} min ` : ""}ago`;
}

export const dayName = (iso: string, pattern = "EEE d") => format(parseISO(iso), pattern);
