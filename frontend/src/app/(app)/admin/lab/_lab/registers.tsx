"use client";

/**
 * Lab: replacements for the two "Most common complaints / diagnoses" cards, each a single panel that
 * takes the place of both. A: two share ribbons; B: the lists written as words; C: one bridge from
 * complaint to diagnosis. Live data (the last 30 days) or a fuller sample month.
 */
import { Fragment, useState } from "react";

import { ComplaintBridge } from "@/components/analytics/complaint-bridge";
import { presetRange, useOverview } from "@/lib/analytics/types";
import { cn } from "@/lib/utils";

import { sampleView } from "@/app/ui/lab/analytics/fixture";

export interface Row {
  label: string;
  count: number;
}

interface Lists {
  complaints: Row[];
  diagnoses: Row[];
  previousComplaints: Row[];
  previousDiagnoses: Row[];
}

/** How a row moved against the previous period, in words. */
function movement(row: Row, previous: Row[]): string {
  const before = previous.find((p) => p.label.toLowerCase() === row.label.toLowerCase())?.count;
  if (before === undefined) return "new this period";
  const change = row.count - before;
  if (change === 0) return "same as the last period";
  return `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than the last period`;
}

/** "1 visit", "3 visits", "2 diagnoses". */
const plural = (n: number, word: string) =>
  `${n} ${n === 1 ? word : word.endsWith("is") ? `${word.slice(0, -2)}es` : `${word}s`}`;

/* ---------------------------------------------------------------- A: two ribbons */

// Pine turns pale in dark mode, so the dark steps start lower: no bright block.
const TONES = [
  "bg-chart-1 dark:bg-chart-1/42",
  "bg-chart-1/75 dark:bg-chart-1/33",
  "bg-chart-1/58 dark:bg-chart-1/26",
  "bg-chart-1/44 dark:bg-chart-1/20",
  "bg-chart-1/33 dark:bg-chart-1/15",
  "bg-chart-1/24 dark:bg-chart-1/11",
];

function Ribbon({
  title,
  rows,
  previous,
  unit,
}: {
  title: string;
  rows: Row[];
  previous: Row[];
  unit: string;
}) {
  const [active, setActive] = useState(0);
  const top = rows.slice(0, 6);
  const rest = rows.slice(6);
  const items = [
    ...top.map((row) => ({ ...row, rest: false })),
    ...(rest.length
      ? [{ label: `${rest.length} more`, count: rest.reduce((acc, row) => acc + row.count, 0), rest: true }]
      : []),
  ];
  const total = items.reduce((acc, item) => acc + item.count, 0) || 1;
  const shown = items[active] ?? items[0];

  if (!items.length) return <p className="text-sm text-ink-muted">Nothing recorded in this period.</p>;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-xl text-ink-heading">{title}</h3>
        <span className="text-xs text-ink-muted">{plural(total, unit)}</span>
      </div>
      <div className="mt-4 flex h-12 gap-1" onPointerLeave={() => setActive(0)}>
        {items.map((item, i) => (
          <button
            key={item.label}
            type="button"
            aria-label={`${item.label}, ${plural(item.count, unit)}`}
            aria-pressed={active === i}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            className="group relative min-w-2.5 basis-0 transition-[flex-grow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none"
            style={{ flexGrow: item.count * (active === i ? 1.7 : 1) }}
          >
            <span
              className={cn(
                "absolute inset-0 origin-left rounded-[10px] motion-safe:animate-grow-x",
                item.rest ? "border border-dashed border-line-strong bg-subtle" : TONES[i],
              )}
              style={{ animationDelay: `${i * 70}ms` }}
            />
            <span
              className={cn(
                "absolute inset-x-1 -bottom-2.5 h-0.5 rounded-pill bg-clay transition-opacity duration-300",
                active === i ? "opacity-100" : "opacity-0",
              )}
            />
            <span className="absolute inset-0 rounded-[10px] group-focus-visible:shadow-[var(--focus-ring)]" />
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-6 min-h-12 text-sm text-ink-body">
        <span className="font-display text-lg text-ink-heading">{shown.label}</span>
        <span className="text-ink-muted">
          {" "}
          {plural(shown.count, unit)}, {Math.round((shown.count / total) * 100)}%
          {shown.rest ? "" : `, ${movement(shown, previous)}`}
        </span>
      </p>
    </div>
  );
}

export function OptionRibbons({ lists }: { lists: Lists }) {
  return (
    <div className="space-y-8">
      <Ribbon
        title="Why they came"
        rows={lists.complaints}
        previous={lists.previousComplaints}
        unit="complaint"
      />
      <Ribbon
        title="What we found"
        rows={lists.diagnoses}
        previous={lists.previousDiagnoses}
        unit="diagnosis"
      />
    </div>
  );
}

/* ---------------------------------------------------------------- B: in words */

/** After item i of n in an English list: the punctuation (kept with the name) and the gap after it. */
const separator = (i: number, n: number): [string, string] =>
  i === n - 1 ? ["", ""] : i === n - 2 ? ["", " and "] : [",", " "];

function Spoken({
  title,
  rows,
  previous,
  unit,
}: {
  title: string;
  rows: Row[];
  previous: Row[];
  unit: string;
}) {
  const [hovered, setHovered] = useState<Row | null>(null);
  if (!rows.length)
    return (
      <div>
        <p className="text-sm text-ink-muted">{title}</p>
        <p className="mt-2 text-ink-muted">Nothing recorded in this period.</p>
      </div>
    );
  // At most two names in large type (ties beyond that move to the next line), then up to three, then
  // the rest as one quiet sentence.
  const lead = rows.filter((row) => row.count === rows[0].count).slice(0, 2);
  const next = rows.slice(lead.length, lead.length + 3);
  const restAll = rows.slice(lead.length + next.length);
  const rest = restAll.slice(0, 5);
  const more = restAll.length - rest.length;
  const sameCount = next.every((row) => row.count === next[0]?.count);

  /** A name with its punctuation inside, so a comma never wraps onto a line of its own. */
  const name = (row: Row, [after, gap]: [string, string], order: number, lower = false, count?: number) => (
    <Fragment key={row.label}>
      <span
        className={
          order < lead.length
            ? "inline-block motion-safe:animate-word-in"
            : "inline motion-safe:animate-[lab-fade_600ms_ease-out_both]"
        }
        style={{ animationDelay: `${(order + 1) * 70}ms` }}
      >
        <span
          tabIndex={0} // focusable so keyboard users get the same read-out as a hover
          onPointerEnter={() => setHovered(row)}
          onPointerLeave={() => setHovered(null)}
          onFocus={() => setHovered(row)}
          onBlur={() => setHovered(null)}
          className="cursor-default rounded-sm underline decoration-transparent decoration-1 underline-offset-[0.2em] transition-colors outline-none hover:decoration-clay focus-visible:decoration-clay"
        >
          {lower ? row.label.charAt(0).toLowerCase() + row.label.slice(1) : row.label}
        </span>
        {count !== undefined ? (
          <span className="font-mono text-sm text-ink-muted">
            {"\u00a0"}
            {count}
          </span>
        ) : null}
        {after}
      </span>
      {gap}
    </Fragment>
  );

  return (
    <div>
      <p className="text-sm text-ink-muted">{title}</p>
      <p className="mt-2 font-display text-[2.1rem] leading-[1.1] text-balance text-ink-heading">
        {lead.map((row, i) => name(row, separator(i, lead.length), i))}
      </p>
      <p className="mt-2 text-sm text-ink-body">
        {plural(lead[0].count, unit)}
        {lead.length > 1 ? " each" : ""}, {movement(lead[0], previous)}
      </p>
      {next.length ? (
        <p className="mt-5 text-lg leading-snug text-ink-heading">
          <span className="text-ink-body">Then </span>
          {next.map((row, i) =>
            name(row, separator(i, next.length), lead.length + i, false, sameCount ? undefined : row.count),
          )}
          {sameCount ? (
            <span className="text-ink-muted">
              , {next[0].count}
              {next.length > 1 ? " each" : ""}
            </span>
          ) : null}
        </p>
      ) : null}
      {rest.length ? (
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Also{" "}
          {rest.map((row, i) =>
            name(
              row,
              more ? (i === rest.length - 1 ? ["", ""] : [",", " "]) : separator(i, rest.length),
              5 + i,
              true,
            ),
          )}
          {more ? ` and ${more} more` : ""}.
        </p>
      ) : null}
      <p aria-live="polite" className="mt-4 h-5 text-xs text-ink-body">
        {hovered ? `${hovered.label}: ${plural(hovered.count, unit)}, ${movement(hovered, previous)}` : ""}
      </p>
    </div>
  );
}

export function OptionWords({ lists }: { lists: Lists }) {
  return (
    <div className="grid gap-10 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-line-soft">
      <div className="sm:pr-8">
        <Spoken
          title="Why they came"
          rows={lists.complaints}
          previous={lists.previousComplaints}
          unit="visit"
        />
      </div>
      <div className="sm:pl-8">
        <Spoken
          title="What we found"
          rows={lists.diagnoses}
          previous={lists.previousDiagnoses}
          unit="visit"
        />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- C: the bridge (chosen) */

/** Option C was chosen and now lives in the dashboard as ComplaintBridge; shown here with sample data. */
export function OptionBridge() {
  const view = sampleView();
  return (
    <div>
      <h3 className="mb-4 font-display text-xl text-ink-heading">Why they came, and what we found</h3>
      <ComplaintBridge
        links={view.complaint_links}
        complaints={view.top_complaints}
        diagnoses={view.top_diagnoses}
        previousComplaints={view.previous_complaints}
        previousDiagnoses={view.previous_diagnoses}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- page */

function useLists(source: "live" | "sample"): { lists: Lists | null; note: string } {
  const overview = useOverview(presetRange(30), source === "live");
  if (source === "sample") {
    const view = sampleView();
    return {
      lists: {
        complaints: view.top_complaints,
        diagnoses: view.top_diagnoses,
        previousComplaints: view.previous_complaints,
        previousDiagnoses: view.previous_diagnoses,
      },
      note: "Sample month",
    };
  }
  if (!overview.data) return { lists: null, note: overview.isError ? "Couldn't load" : "Loading…" };
  return {
    lists: {
      complaints: overview.data.top_complaints.slice(0, 8),
      diagnoses: overview.data.top_diagnoses.slice(0, 8),
      previousComplaints: overview.data.previous_top_complaints,
      previousDiagnoses: overview.data.previous_top_diagnoses,
    },
    note: "Your clinic, last 30 days",
  };
}

const OPTIONS = [
  {
    key: "A",
    title: "Two ribbons",
    idea: "Each list is one strip split by share; hover a part to grow it and name it. One caption line, no list.",
  },
  {
    key: "B",
    title: "In words",
    idea: "No bars: the leader in large type, ties grouped, the rest as one quiet line. Hover a name for its count and change.",
  },
  {
    key: "C",
    title: "From complaint to diagnosis",
    idea: "One picture for both: what each complaint turned out to be. Hover a name to trace it.",
  },
];

export function RegistersLab() {
  const [source, setSource] = useState<"live" | "sample">("live");
  const { lists, note } = useLists(source);

  return (
    <div className="space-y-14 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-ink-heading">Complaints and diagnoses</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-body">
            Three ways to replace the two ranked cards with one calm panel, each shown at the width it would
            get beside &ldquo;Who we saw&rdquo;.
          </p>
        </div>
        <div
          role="group"
          aria-label="Data"
          className="inline-flex rounded-pill border border-line bg-card p-1"
        >
          {(["live", "sample"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={source === value}
              onClick={() => setSource(value)}
              className={cn(
                "h-8 rounded-pill px-3.5 text-xs font-medium transition-colors",
                source === value
                  ? "bg-subtle text-ink-heading shadow-highlight"
                  : "text-ink-muted hover:text-ink-heading",
              )}
            >
              {value === "live" ? "Live data" : "Sample month"}
            </button>
          ))}
        </div>
      </div>

      {OPTIONS.map((option) => (
        <section key={option.key} aria-labelledby={`opt-${option.key}`}>
          <h3 id={`opt-${option.key}`} className="text-sm font-medium text-ink-heading">
            {option.key}. {option.title}
            <span className="ml-2 font-normal text-ink-muted">{option.idea}</span>
          </h3>
          <div className="mt-4 grid gap-5 lg:grid-cols-3">
            <div className="rounded-lg border border-line bg-card p-6 shadow-highlight lg:col-span-2">
              {option.key === "C" ? (
                <OptionBridge />
              ) : lists ? (
                <>
                  <p className="mb-5 text-xs text-ink-muted">{note}</p>
                  {option.key === "A" ? <OptionRibbons lists={lists} /> : <OptionWords lists={lists} />}
                </>
              ) : (
                <p className="text-sm text-ink-muted">{note}</p>
              )}
            </div>
            <div className="hidden place-items-center rounded-lg border border-dashed border-line-strong text-sm text-ink-muted lg:grid">
              Who we saw stays here
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
