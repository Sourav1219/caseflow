"use client";

/**
 * Demo 1, "The clinic day": the dashboard opens on today as a rack of test tubes on the clinic's
 * hours (one tube per booking, one lane per doctor, the tube's fill = where that patient is). As you
 * scroll, the stage stays pinned and the camera steps back along the same time axis: today becomes
 * one row of this week, then one row of the month, so a single picture answers "how is today going"
 * and "how was the month". Semantic zoom driven by scroll (motion useScroll), our own code.
 * Hover a tube for its token, time and state. Reduced motion: no scroll zoom; the three buttons switch
 * the view at once.
 */
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { Hatch } from "@/components/analytics/hatch";
import { AnimatedNumber } from "@/components/fx/animated-number";
import { useLenis } from "@/components/fx/lenis-provider";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import {
  DAYS,
  DOCTORS,
  MONTH,
  NOW,
  OPEN,
  SLOT,
  SPAN,
  STATE_LABEL,
  TODAY_DAY,
  clock,
  countStates,
  dayName,
  hourLabel,
  type Booking,
  type Day,
  type TubeState,
} from "./sample";
import { Tube } from "./tube";

const N = DAYS.length;
const LEVELS = ["Today", "This week", MONTH.label] as const;
/** Scroll progress at which each view is fully reached (the stage holds between them). */
const STOPS = [0.06, 0.5, 0.94];
const pct = (minutes: number) => ((minutes - OPEN) / SPAN) * 100;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const logLerp = (a: number, b: number, t: number) => Math.exp(lerp(Math.log(a), Math.log(b), t));

/** Row height, gap and upward shift for a zoom level z (0 = today, 1 = week, 2 = month). */
function geometry(z: number, S: number) {
  const day = Math.min(300, S * 0.72);
  const week = (S - 6 * 10) / 7;
  const month = (S - 29 * 3) / 30;
  const h = z <= 1 ? logLerp(day, week, z) : logLerp(week, month, z - 1);
  const g = z <= 1 ? logLerp(S, 10, z) : logLerp(10, 3, z - 1);
  // Today sits in the middle at z = 0 and settles at the bottom by the week view.
  const shift = ((S - day) / 2) * Math.max(0, 1 - z);
  return { h, g, shift };
}

const today = countStates(TODAY_DAY.bookings);

const CAPTIONS: { title: ReactNode; note: ReactNode }[] = [
  {
    title: (
      <>
        <Num value={today.seen} /> seen, <Num value={today.waiting} /> waiting and <Num value={today.with} />{" "}
        with a doctor
      </>
    ),
    note: <Legend />,
  },
  {
    title: (
      <>
        <Num value={MONTH.weekSeen} /> visits this week
      </>
    ),
    note: `${dayName(MONTH.weekBusiest.date, "EEEE")} was the busiest, with ${MONTH.weekBusiest.seen}. Sunday the clinic was closed.`,
  },
  {
    title: (
      <>
        <Num value={MONTH.visits} /> visits in {MONTH.label}
      </>
    ),
    note: `${MONTH.visits - MONTH.previousVisits} more than ${MONTH.previousLabel}. ${Math.round(MONTH.missedRate * 100)}% of bookings were missed; the busiest day was ${dayName(MONTH.busiest.date, "EEEE d MMMM")}, with ${MONTH.busiest.seen}.`,
  },
];

function Num({ value }: { value: number }) {
  return <AnimatedNumber value={value} className="text-ink-heading" />;
}

function Legend() {
  const items: TubeState[] = ["booked", "waiting", "with", "seen"];
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-2">
      {items.map((state) => (
        <span key={state} className="flex items-center gap-2">
          <Tube state={state} className="h-5 w-2.5" />
          <span>
            {STATE_LABEL[state]} <span className="font-mono text-ink-heading">{today[state]}</span>
          </span>
        </span>
      ))}
    </span>
  );
}

interface Hover {
  booking: Booking;
  day: Day;
  x: number;
  y: number;
}

function Row({
  day,
  index,
  S,
  z,
  onHover,
}: {
  day: Day;
  index: number;
  S: number;
  z: MotionValue<number>;
  onHover: (hover: Hover | null) => void;
}) {
  const y = useTransform(z, (value) => {
    const { h, g, shift } = geometry(value, S);
    return S - (N - index) * h - (N - 1 - index) * g - shift;
  });
  const height = useTransform(z, (value) => geometry(value, S).h);
  return (
    <motion.div
      className="group/row absolute inset-x-0 top-0"
      style={{ y, height }}
      data-today={day.today || undefined}
    >
      {/* Date on the left and the day's count on the right, once the camera has stepped back. */}
      <span
        className={cn(
          "absolute top-1/2 right-full mr-3 -translate-y-1/2 font-mono text-[11px] whitespace-nowrap",
          day.today ? "text-ink-heading" : "text-ink-muted",
        )}
        style={{ opacity: "var(--rows)" }}
      >
        {dayName(day.date)}
      </span>
      <span
        className="absolute top-1/2 left-full ml-3 -translate-y-1/2 font-mono text-[11px] text-ink-muted tabular-nums"
        style={{ opacity: "var(--rows)" }}
      >
        {day.open ? day.seen : ""}
      </span>

      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-sm transition-colors",
          day.today ? "bg-accent-soft/60" : "group-hover/row:bg-subtle",
        )}
        style={{ opacity: day.today ? "calc(var(--rows) * 1)" : 1 }}
      />
      {day.open ? (
        <>
          {[0, 1].map((lane) => (
            <span
              key={lane}
              aria-hidden
              className="absolute inset-x-0 h-px bg-line-soft"
              style={{ top: `${lane * 50 + 25}%` }}
            />
          ))}
          {day.bookings.map((booking) => (
            <span
              key={booking.id}
              className="absolute p-[1.5px] transition-transform duration-200 hover:-translate-y-1"
              style={{
                left: `${pct(booking.start)}%`,
                width: `${(SLOT / SPAN) * 100}%`,
                top: booking.doctor ? "50%" : "0%",
                height: "50%",
              }}
              onPointerEnter={(event) => {
                const stage = event.currentTarget.closest("[data-stage]")?.getBoundingClientRect();
                const box = event.currentTarget.getBoundingClientRect();
                if (stage)
                  onHover({ booking, day, x: box.left + box.width / 2 - stage.left, y: box.top - stage.top });
              }}
              onPointerLeave={() => onHover(null)}
            >
              <Tube state={booking.state} className={cn("size-full", booking.walkIn && "border-dashed")} />
              <span
                className="pointer-events-none absolute inset-x-0 top-1.5 text-center font-mono text-[9px] text-ink-muted max-md:hidden"
                style={{ opacity: "var(--detail)" }}
              >
                {booking.token}
              </span>
            </span>
          ))}
        </>
      ) : (
        <span className="absolute inset-0 overflow-hidden rounded-sm opacity-40">
          <Hatch />
        </span>
      )}
    </motion.div>
  );
}

export function DayZoom() {
  const reduced = usePrefersReducedMotion();
  const lenis = useLenis();
  const outer = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [S, setS] = useState(480);
  const [level, setLevel] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);

  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setS(node.clientHeight));
    observer.observe(node);
    setS(node.clientHeight);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({ target: outer, offset: ["start start", "end end"] });
  const scrolled = useTransform(
    scrollYProgress,
    [0, STOPS[0], 0.38, STOPS[1] - 0.02, STOPS[1] + 0.02, 0.82, STOPS[2], 1],
    [0, 0, 1, 1, 1, 2, 2, 2],
  );
  const smooth = useSpring(scrolled, { stiffness: 140, damping: 28, mass: 0.6 });
  const stepped = useMotionValue(0);
  const z = reduced ? stepped : smooth;

  const detail = useTransform(z, [0, 0.35], [1, 0]);
  const rows = useTransform(z, [0.35, 0.85], [0, 1]);
  const laneOpacity = useTransform(z, [0, 0.3], [1, 0]);
  const todayTop = useTransform(z, (value) => {
    const { h, shift } = geometry(value, S);
    return S - h - shift;
  });
  const todayHeight = useTransform(z, (value) => geometry(value, S).h);

  useMotionValueEvent(z, "change", (value) => {
    const next = value < 0.5 ? 0 : value < 1.5 ? 1 : 2;
    if (next !== level) setLevel(next);
  });

  const go = (index: number) => {
    if (reduced) {
      stepped.set(index);
      setLevel(index);
      return;
    }
    const node = outer.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top + window.scrollY;
    const target = top + STOPS[index] * (node.offsetHeight - window.innerHeight);
    if (lenis) lenis.scrollTo(target, { duration: 1.4 });
    else window.scrollTo({ top: target, behavior: "smooth" });
  };

  return (
    <section
      ref={outer}
      aria-labelledby="day-title"
      className="relative"
      style={{ height: reduced ? undefined : "340vh" }}
    >
      <motion.div
        data-stage
        className={cn(
          "flex flex-col gap-5 py-4",
          reduced
            ? "h-[calc(100dvh-4rem)] min-h-[34rem]"
            : "sticky top-16 h-[calc(100dvh-4rem)] min-h-[34rem]",
        )}
        style={{ "--detail": detail, "--rows": rows } as unknown as CSSProperties}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-muted">
              Good morning, Anita. It&apos;s {clock(NOW)} on Monday 30 November.
            </p>
            <div className="relative mt-2 min-h-[6rem] sm:min-h-[6.5rem]">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={level}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -18 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                  <h2
                    id="day-title"
                    className="font-display text-2xl leading-tight text-ink-heading sm:text-3xl lg:text-[2.6rem]"
                  >
                    {CAPTIONS[level].title}
                  </h2>
                  <div className="mt-2 max-w-2xl text-sm text-ink-body">{CAPTIONS[level].note}</div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div
            role="group"
            aria-label="View"
            className="inline-flex rounded-pill border border-line bg-card p-1"
          >
            {LEVELS.map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={level === index}
                onClick={() => go(index)}
                className={cn(
                  "relative h-8 rounded-pill px-3.5 text-xs font-medium transition-colors",
                  level === index ? "text-ink-heading" : "text-ink-muted hover:text-ink-heading",
                )}
              >
                {level === index ? (
                  <motion.span
                    layoutId="day-zoom-level"
                    className="absolute inset-0 rounded-pill bg-subtle shadow-highlight"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* The clinic's hours: the one axis every view shares. */}
        <div className="relative mr-10 ml-16 h-6 sm:ml-24" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => 9 + i).map((hour) => (
            <span
              key={hour}
              className="absolute bottom-0 -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-ink-muted max-sm:[&:nth-child(even)]:hidden"
              style={{ left: `${pct(hour * 60)}%` }}
            >
              {hourLabel(hour)}
            </span>
          ))}
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div ref={track} className="absolute inset-y-0 right-10 left-16 sm:left-24">
            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="absolute inset-y-0 w-px bg-line-soft"
                style={{ left: `${pct((9 + i) * 60)}%` }}
              />
            ))}
            {DAYS.map((day, index) => (
              <Row key={day.date} day={day} index={index} S={S} z={z} onHover={setHover} />
            ))}

            {/* Doctor lanes, named while today fills the stage. */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute right-full mr-3 w-20 text-right text-xs text-ink-body"
              style={{ y: todayTop, height: todayHeight, opacity: laneOpacity }}
            >
              {DOCTORS.map((doctor, lane) => (
                <span
                  key={doctor.short}
                  className="absolute right-0 -translate-y-1/2"
                  style={{ top: `${lane * 50 + 25}%` }}
                >
                  <span className="sm:hidden">{doctor.initials}</span>
                  <span className="max-sm:hidden">{doctor.short}</span>
                </span>
              ))}
            </motion.div>

            {/* Now: the only clay on the page. */}
            <span
              aria-hidden
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-clay"
              style={{ left: `${pct(NOW)}%` }}
            >
              <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 rounded-full bg-clay">
                <span className="absolute inset-0 rounded-full bg-clay motion-safe:animate-[lab-pulse_1.8s_ease-out_infinite]" />
              </span>
            </span>
          </div>

          {hover ? (
            <div
              role="status"
              className="pointer-events-none absolute z-10 w-max -translate-x-1/2 -translate-y-full rounded-md bg-inverse px-3 py-2 text-xs text-on-inverse-body shadow-card"
              style={{ left: hover.x, top: hover.y - 8 }}
            >
              <p className="font-medium text-on-inverse">
                Token {hover.booking.token}, {clock(hover.booking.start)} with{" "}
                {DOCTORS[hover.booking.doctor].short}
              </p>
              <p className="mt-0.5">
                {hover.day.today ? "" : `${dayName(hover.day.date, "EEE d MMM")}: `}
                {STATE_LABEL[hover.booking.state]}
                {hover.booking.waited ? `, ${hover.booking.waited} min so far` : ""}
                {hover.booking.walkIn ? " (walk-in)" : ""}
              </p>
            </div>
          ) : null}
        </div>
        <p className="sr-only">
          Today: {today.seen} seen, {today.waiting} waiting, {today.with} with a doctor, {today.booked} still
          to come. {MONTH.visits} visits in {MONTH.label}.
        </p>
      </motion.div>
    </section>
  );
}
