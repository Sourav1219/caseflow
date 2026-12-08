"use client";

/**
 * PatientDots: who was seen, one dot per patient (or per two or five on a long period), in rows by age
 * band. Gender is told by shape as well as colour: male is a filled --chart-1 dot, female a filled
 * --chart-2 dot, other a hollow ring in muted ink. Replaces the gender donut and the age-band bars with
 * one picture that answers both, at the honest scale of a small clinic. Dots settle in once per row.
 */
import { cn } from "@/lib/utils";

import type { AgeGenderRow, Gender } from "./view";

const GENDERS: { key: Gender; label: string; dot: string }[] = [
  { key: "MALE", label: "Male", dot: "bg-chart-1" },
  { key: "FEMALE", label: "Female", dot: "bg-chart-2" },
  { key: "OTHER", label: "Other", dot: "border-2 border-ink-muted" },
];

function Dot({ className, delay }: { className: string; delay?: number }) {
  return (
    <span
      aria-hidden
      className={cn("size-3 shrink-0 rounded-pill motion-safe:animate-cell-in", className)}
      style={delay === undefined ? undefined : { animationDelay: `${delay}ms` }}
    />
  );
}

export function PatientDots({ rows }: { rows: AgeGenderRow[] }) {
  const totals = Object.fromEntries(
    GENDERS.map(({ key }) => [key, rows.reduce((sum, row) => sum + row.counts[key], 0)]),
  ) as Record<Gender, number>;
  const everyone = totals.MALE + totals.FEMALE + totals.OTHER;
  const unit = everyone > 300 ? 5 : everyone > 120 ? 2 : 1;

  return (
    <div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {GENDERS.map(({ key, label, dot }) => (
          <li key={key} className="flex items-center gap-2">
            <Dot className={dot} />
            <span className="text-ink-body">{label}</span>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {totals[key]}
              {everyone ? ` (${Math.round((totals[key] / everyone) * 100)}%)` : ""}
            </span>
          </li>
        ))}
      </ul>

      <ol className="mt-5 space-y-3">
        {rows.map((row, rowIndex) => {
          const count = row.counts.MALE + row.counts.FEMALE + row.counts.OTHER;
          let index = 0;
          return (
            <li key={row.band} className="grid grid-cols-[3rem_minmax(0,1fr)_2rem] items-center gap-3">
              <span className="font-mono text-xs text-ink-muted">{row.band}</span>
              <span className="flex min-h-3 flex-wrap gap-1.5">
                {GENDERS.flatMap(({ key, dot }) =>
                  Array.from({ length: Math.round(row.counts[key] / unit) }, (_, n) => (
                    <Dot key={`${key}-${n}`} className={dot} delay={rowIndex * 70 + index++ * 14} />
                  )),
                )}
              </span>
              <span className="text-right font-mono text-sm text-ink-heading tabular-nums">{count}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-ink-muted">
        {unit === 1 ? "Each dot is one patient" : `Each dot is ${unit} patients`}, counted once, by age today.
      </p>

      {/* sr-only on the wrapper: a <table> ignores the 1px width and would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>Patients seen by age band and gender</caption>
          <thead>
            <tr>
              <th scope="col">Age band</th>
              {GENDERS.map(({ key, label }) => (
                <th key={key} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.band}>
                <th scope="row">{row.band}</th>
                {GENDERS.map(({ key }) => (
                  <td key={key}>{row.counts[key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
