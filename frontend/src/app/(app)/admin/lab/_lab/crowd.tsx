"use client";

/**
 * Demo 2, "One crowd": a single crowd of dots on a pinned stage that regroups itself for each
 * question as you scroll the chapters beside it: today's bookings along the way through the clinic,
 * the month as a calendar of small clusters, new and returning people, why they came, what was found,
 * who they were, and the two doctors. Each dot is one booking, visit or person (the chapter says
 * which), so the picture is always countable. Groups are sunflower-packed (phyllotaxis) clusters;
 * hover a group (or, today, a dot) and the read-out under the stage names it. Our own code
 * (scrollytelling pattern), motion springs. Reduced motion: the dots jump to each arrangement.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import {
  DAYS,
  MONTH,
  NOW,
  STATE_LABEL,
  TODAY_DAY,
  clock,
  countStates,
  dayName,
  type TubeState,
} from "./sample";

const W = 640;
const H = 600;

type Tone = "pine" | "clay" | "ochre" | "sage" | "muted" | "hollow";

const TONE: Record<Tone, string> = {
  pine: "fill-chart-1 stroke-transparent",
  clay: "fill-chart-2 stroke-transparent",
  ochre: "fill-chart-3 stroke-transparent",
  sage: "fill-chart-4 stroke-transparent",
  muted: "fill-chart-5 stroke-transparent",
  hollow: "fill-card stroke-ink-muted",
};

interface Dot {
  x: number;
  y: number;
  group: number;
  tone: Tone;
  note?: string;
}

interface Group {
  x: number;
  y: number;
  r: number;
  label: string;
  /** Second line under the label (the count, usually). */
  sub: string;
  /** What the read-out says when this group is hovered. */
  detail: string;
  /** Where the label sits: under the cluster (default) or to its left. */
  labelAt?: "below" | "left" | "top";
}

interface Scene {
  dots: Dot[];
  groups: Group[];
  extra?: "path" | "weekdays";
}

/** Sunflower packing: n positions around (cx, cy), spacing s. */
function sunflower(n: number, cx: number, cy: number, s = 15) {
  return Array.from({ length: n }, (_, k) => {
    const angle = k * 2.399963;
    const radius = s * 0.56 * Math.sqrt(k + 0.5);
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
}
const radiusOf = (n: number, s = 15) => s * 0.56 * Math.sqrt(Math.max(n, 1)) + s * 0.5;

/** Lay clusters out in rows across the stage, biggest first, each row centred. */
function flow(counts: number[], top: number, bottom: number, s = 15) {
  const radii = counts.map((n) => radiusOf(n, s));
  const rows: number[][] = [[]];
  let width = 0;
  radii.forEach((r, i) => {
    const need = 2 * r + 48;
    if (width + need > W - 40 && rows[rows.length - 1].length) {
      rows.push([]);
      width = 0;
    }
    rows[rows.length - 1].push(i);
    width += need;
  });
  const centres: { x: number; y: number }[] = [];
  const rowHeights = rows.map((row) => Math.max(...row.map((i) => radii[i])) * 2 + 64);
  const total = rowHeights.reduce((a, b) => a + b, 0);
  let y = top + Math.max(0, (bottom - top - total) / 2);
  rows.forEach((row, r) => {
    const rowWidth = row.reduce((acc, i) => acc + 2 * radii[i] + 48, 0) - 48;
    let x = (W - rowWidth) / 2;
    row.forEach((i) => {
      centres[i] = { x: x + radii[i], y: y + rowHeights[r] / 2 - 18 };
      x += 2 * radii[i] + 48;
    });
    y += rowHeights[r];
  });
  return { centres, radii };
}

function clusters(rows: { label: string; count: number; tone: Tone }[], unit: string, total: number): Scene {
  const { centres, radii } = flow(
    rows.map((row) => row.count),
    40,
    H - 20,
  );
  const dots: Dot[] = [];
  const groups: Group[] = rows.map((row, g) => {
    for (const p of sunflower(row.count, centres[g].x, centres[g].y))
      dots.push({ ...p, group: g, tone: row.tone });
    return {
      ...centres[g],
      r: radii[g],
      label: row.label,
      sub: String(row.count),
      detail: `${row.label}: ${row.count} ${unit} (${Math.round((row.count / total) * 100)}%)`,
    };
  });
  return { dots, groups };
}

const today = countStates(TODAY_DAY.bookings);
const ORDER: TubeState[] = ["booked", "waiting", "with", "seen"];
const STATE_TONE: Record<TubeState, Tone> = {
  booked: "hollow",
  waiting: "ochre",
  with: "clay",
  seen: "pine",
  missed: "hollow",
};

function sceneNow(): Scene {
  const xs = [105, 265, 400, 540];
  const dots: Dot[] = [];
  const groups = ORDER.map((state, g) => {
    const members = TODAY_DAY.bookings.filter((b) => b.state === state);
    const y = 300 + (g % 2 ? -26 : 26);
    sunflower(members.length, xs[g], y, 21).forEach((p, k) =>
      dots.push({
        ...p,
        group: g,
        tone: STATE_TONE[state],
        note: `Token ${members[k].token}, ${clock(members[k].start)}${members[k].walkIn ? " walk-in" : ""}: ${STATE_LABEL[state].toLowerCase()}${members[k].waited ? `, ${members[k].waited} min so far` : ""}`,
      }),
    );
    return {
      x: xs[g],
      y,
      r: radiusOf(members.length, 21),
      label: STATE_LABEL[state],
      sub: String(members.length),
      detail: `${STATE_LABEL[state]}: ${members.length} of ${TODAY_DAY.bookings.length} bookings`,
    };
  });
  return { dots, groups, extra: "path" };
}

function sceneMonth(): Scene {
  const dots: Dot[] = [];
  const firstWeekday = DAYS[0].weekday;
  const colW = (W - 40) / 7;
  const rowH = (H - 90) / 6;
  const groups: Group[] = DAYS.map((day, i) => {
    const slot = i + firstWeekday;
    const x = 20 + colW * (slot % 7) + colW / 2;
    const y = 70 + rowH * Math.floor(slot / 7) + rowH / 2 + 6;
    sunflower(day.seen, x, y, 11.5).forEach((p) =>
      dots.push({ ...p, group: i, tone: day.today ? "clay" : "pine" }),
    );
    return {
      x,
      y,
      r: Math.max(radiusOf(day.seen, 11.5), 14),
      label: String(Number(day.date.slice(8))),
      sub: "",
      labelAt: "top",
      detail: day.open
        ? `${dayName(day.date, "EEEE d MMMM")}: ${day.seen} visits${day.missed ? `, ${day.missed} missed` : ""}${day.today ? " so far" : ""}`
        : `${dayName(day.date, "EEEE d MMMM")}: closed`,
    };
  });
  return { dots, groups, extra: "weekdays" };
}

function sceneNewFaces(): Scene {
  return clusters(
    [
      { label: "New to the clinic", count: MONTH.firstTime, tone: "clay" },
      { label: "Seen before", count: MONTH.returning, tone: "pine" },
    ],
    "people",
    MONTH.patients,
  );
}

function sceneTop(source: typeof MONTH.complaints, unit: string): Scene {
  return clusters(
    [
      ...source.rows.map((row, i) => ({ ...row, tone: (i === 0 ? "clay" : "pine") as Tone })),
      { label: "Other", count: source.other, tone: "muted" as Tone },
    ],
    unit,
    MONTH.visits,
  );
}

function sceneAges(): Scene {
  const dots: Dot[] = [];
  const perLine = 24;
  const step = 15.5;
  const rowGap = 26;
  const heights = MONTH.ages.map(
    (band) => Math.ceil((band.female + band.male + band.other) / perLine) * step,
  );
  let y = (H - heights.reduce((a, b) => a + b, 0) - rowGap * (MONTH.ages.length - 1)) / 2 + 6;
  const groups: Group[] = MONTH.ages.map((band, g) => {
    const people: Tone[] = [
      ...Array<Tone>(band.female).fill("clay"),
      ...Array<Tone>(band.male).fill("pine"),
      ...Array<Tone>(band.other).fill("hollow"),
    ];
    people.forEach((tone, k) =>
      dots.push({ x: 140 + (k % perLine) * step, y: y + Math.floor(k / perLine) * step, group: g, tone }),
    );
    const group: Group = {
      x: 140 + (perLine * step) / 2,
      y: y + heights[g] / 2 - step / 2,
      r: Math.max(heights[g], 24),
      label: band.band,
      sub: String(people.length),
      labelAt: "left",
      detail: `${band.band}: ${people.length} people, ${band.female} women, ${band.male} men${band.other ? `, ${band.other} other` : ""}`,
    };
    y += heights[g] + rowGap;
    return group;
  });
  return { dots, groups };
}

function sceneDoctors(): Scene {
  return clusters(
    MONTH.doctors.map((doctor, i) => ({
      label: doctor.short,
      count: doctor.visits,
      tone: (i ? "sage" : "pine") as Tone,
    })),
    "visits",
    MONTH.visits,
  );
}

interface Chapter {
  kicker: string;
  title: string;
  body: string;
  scene: Scene;
}

const CHAPTERS: Chapter[] = [
  {
    kicker: `Good morning, Anita. Right now, ${clock(NOW)}`,
    title: `${TODAY_DAY.bookings.length} bookings today: ${today.seen} seen, ${today.with} with a doctor, ${today.waiting} waiting`,
    body: "Each dot is one booking, on its way from still to come to seen. Hover a dot for its token.",
    scene: sceneNow(),
  },
  {
    kicker: "The month",
    title: `${MONTH.visits} visits in ${MONTH.label}, ${MONTH.visits - MONTH.previousVisits} more than ${MONTH.previousLabel}`,
    body: "Now each dot is one completed visit, grouped by day. Sundays the clinic is closed; today's visits so far are in clay.",
    scene: sceneMonth(),
  },
  {
    kicker: "New faces",
    title: `${MONTH.patients} people, ${MONTH.firstTime} of them new to the clinic`,
    body: "One dot per person, counted once however often they came.",
    scene: sceneNewFaces(),
  },
  {
    kicker: "Why they came",
    title: `${MONTH.complaints.rows[0].label} brought in the most people`,
    body: "Chief complaints, one dot per visit. Smaller complaints are gathered under Other.",
    scene: sceneTop(MONTH.complaints, "visits"),
  },
  {
    kicker: "What we found",
    title: `${MONTH.diagnoses.rows[0].label} was the most common diagnosis`,
    body: "Diagnoses, one dot per visit.",
    scene: sceneTop(MONTH.diagnoses, "visits"),
  },
  {
    kicker: "Who we saw",
    title: "Most were between 41 and 60",
    body: "One dot per person, by age band: women in clay, men in pine, other as a ring.",
    scene: sceneAges(),
  },
  {
    kicker: "Two doctors",
    title: `${MONTH.doctors[0].short} saw ${MONTH.doctors[0].visits}, ${MONTH.doctors[1].short} ${MONTH.doctors[1].visits}`,
    body: `On average ${MONTH.doctors[0].avgConsult} and ${MONTH.doctors[1].avgConsult} minutes a consultation, against a 15-minute slot.`,
    scene: sceneDoctors(),
  },
];

/** Dot radius per chapter (denser arrangements get smaller dots). */
const DOT_R = [8, 4.8, 6.3, 6.3, 6.3, 6, 5.6];
const POOL = Math.max(...CHAPTERS.map((chapter) => chapter.scene.dots.length));

function wrap(text: string, max = 18): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function Stage({ active }: { active: number }) {
  const reduced = usePrefersReducedMotion();
  const scene = CHAPTERS[active].scene;
  // Hover state remembers its chapter, so it lapses by itself when the chapter changes.
  const [hovered, setHovered] = useState<{ chapter: number; group: number } | null>(null);
  const [noted, setNoted] = useState<{ chapter: number; text: string } | null>(null);
  const focus = hovered?.chapter === active ? hovered.group : null;
  const note = noted?.chapter === active ? noted.text : null;
  const setFocus = (group: number | null) => setHovered(group === null ? null : { chapter: active, group });
  const setNote = (text: string | null) => setNoted(text === null ? null : { chapter: active, text });
  const readout = note ?? (focus !== null ? scene.groups[focus]?.detail : null);

  return (
    <div className="flex h-full flex-col">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="min-h-0 w-full flex-1"
        role="img"
        aria-label={CHAPTERS[active].title}
      >
        <AnimatePresence>
          {scene.extra === "path" ? (
            <motion.path
              key="path"
              d="M 40 330 C 160 250, 200 360, 265 274 S 360 230, 400 326 S 500 340, 600 274"
              fill="none"
              className="stroke-line-strong"
              strokeWidth="1.5"
              strokeDasharray="3 6"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 1.2, ease: [0.65, 0, 0.35, 1] }}
            />
          ) : null}
          {scene.extra === "weekdays" ? (
            <motion.g key="weekdays" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => (
                <text
                  key={name}
                  x={20 + ((W - 40) / 7) * i + (W - 40) / 14}
                  y={40}
                  textAnchor="middle"
                  className="fill-ink-muted font-mono text-[11px]"
                >
                  {name}
                </text>
              ))}
            </motion.g>
          ) : null}
        </AnimatePresence>

        {Array.from({ length: POOL }, (_, i) => {
          const dot = scene.dots[i];
          const shown = Boolean(dot);
          const dim = focus !== null && dot && dot.group !== focus;
          return (
            <motion.circle
              key={i}
              r={DOT_R[active]}
              strokeWidth={1.5}
              className={cn(
                "transition-[fill,stroke] duration-500",
                TONE[dot?.tone ?? "pine"],
                active === 0 && shown ? "cursor-default" : "pointer-events-none",
              )}
              initial={false}
              animate={{
                x: dot?.x ?? W / 2,
                y: dot?.y ?? H / 2,
                opacity: shown ? (dim ? 0.18 : 1) : 0,
                scale: shown ? 1 : 0,
              }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 70, damping: 15, mass: 0.9, delay: (i % 97) * 0.004 }
              }
              onPointerEnter={() => dot?.note && setNote(dot.note)}
              onPointerLeave={() => setNote(null)}
            />
          );
        })}

        <AnimatePresence mode="wait">
          <motion.g
            key={active}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.35 }}
          >
            {scene.groups.map((group, g) => {
              const lines = wrap(group.label);
              const on = focus === g;
              const below = group.labelAt === undefined || group.labelAt === "below";
              return (
                <g key={`${active}-${g}`}>
                  {/* Hover target for the whole group (the dots themselves are small). */}
                  {group.labelAt === "left" ? (
                    <rect
                      x={30}
                      y={group.y - group.r / 2 - 8}
                      width={W - 60}
                      height={group.r + 16}
                      fill="transparent"
                      onPointerEnter={() => setFocus(g)}
                      onPointerLeave={() => setFocus(null)}
                    />
                  ) : (
                    <circle
                      cx={group.x}
                      cy={group.y}
                      r={group.r + 10}
                      fill="transparent"
                      className={active === 0 ? "pointer-events-none" : undefined}
                      onPointerEnter={() => setFocus(g)}
                      onPointerLeave={() => setFocus(null)}
                    />
                  )}
                  {group.labelAt === "top" ? (
                    <text
                      x={group.x - (W - 40) / 14 + 8}
                      y={group.y - (H - 90) / 12 + 8}
                      className={cn("font-mono text-[10px]", on ? "fill-ink-heading" : "fill-ink-muted")}
                    >
                      {group.label}
                    </text>
                  ) : null}
                  {group.labelAt === "left" ? (
                    <>
                      <text x={40} y={group.y + 4} className="fill-ink-body font-mono text-[12px]">
                        {group.label}
                      </text>
                      <text
                        x={W - 40}
                        y={group.y + 4}
                        textAnchor="end"
                        className="fill-ink-heading font-mono text-[12px]"
                      >
                        {group.sub}
                      </text>
                    </>
                  ) : null}
                  {below ? (
                    <text
                      x={group.x}
                      y={group.y + group.r + 20}
                      textAnchor="middle"
                      className={cn("text-[13px]", on ? "fill-ink-heading font-medium" : "fill-ink-body")}
                    >
                      {lines.map((line, l) => (
                        <tspan key={line} x={group.x} dy={l ? 16 : 0}>
                          {line}
                        </tspan>
                      ))}
                      <tspan x={group.x} dy={17} className="fill-ink-heading font-mono text-[12px]">
                        {group.sub}
                      </tspan>
                    </text>
                  ) : null}
                </g>
              );
            })}
          </motion.g>
        </AnimatePresence>
      </svg>
      <p aria-live="polite" className="h-10 shrink-0 text-center text-sm text-ink-body">
        {readout ?? <span className="text-ink-muted">Hover a group to read it.</span>}
      </p>
    </div>
  );
}

export function Crowd() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-50% 0px -49% 0px" },
    );
    refs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      aria-label="The clinic as one crowd"
      className="relative grid gap-x-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
    >
      <div className="sticky top-16 z-10 h-[50dvh] bg-paper pt-2 lg:order-2 lg:h-[calc(100dvh-4rem)] lg:py-6">
        <Stage active={active} />
      </div>

      <div className="lg:order-1">
        {CHAPTERS.map((chapter, i) => (
          <article
            key={chapter.kicker}
            ref={(node) => {
              refs.current[i] = node;
            }}
            data-index={i}
            className={cn(
              "flex min-h-[60dvh] flex-col justify-center py-10 transition-opacity duration-500 lg:min-h-[78dvh]",
              active === i ? "opacity-100" : "opacity-30",
            )}
          >
            <p className="text-sm text-ink-muted">{chapter.kicker}</p>
            <h2 className="mt-3 font-display text-3xl leading-[1.1] text-balance text-ink-heading sm:text-4xl">
              {chapter.title}
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-ink-body">{chapter.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
