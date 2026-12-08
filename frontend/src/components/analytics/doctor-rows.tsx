"use client";

/**
 * DoctorRows: the admin's per-doctor comparison as rows, not a bare table: each doctor's share of the
 * clinic's visits as a bar with the count, patients, follow-up share and average consultation against
 * the slot length. Bars grow once. Stacked below lg: the four columns didn't fit a 768 px screen (audit Q03).
 */
import type { DoctorRow } from "./view";

const initials = (name: string) =>
  name
    .replace(/^Dr\.?\s*/, "")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("");

export function DoctorRows({ rows, slot }: { rows: DoctorRow[]; slot: number }) {
  const total = rows.reduce((sum, row) => sum + row.visits, 0) || 1;
  return (
    <div role="table" aria-label="Visits per doctor" className="text-sm">
      <div
        role="row"
        className="hidden grid-cols-[minmax(12rem,1.2fr)_minmax(0,2fr)_7rem_8rem] gap-6 pb-2 text-xs text-ink-muted lg:grid"
      >
        <span role="columnheader">Doctor</span>
        <span role="columnheader">Share of visits</span>
        <span role="columnheader" className="text-right">
          Follow-ups
        </span>
        <span role="columnheader" className="text-right">
          Consultation
        </span>
      </div>
      {rows.map((row, index) => {
        const share = row.visits / total;
        return (
          <div
            role="row"
            key={row.doctor}
            className="grid grid-cols-2 items-center gap-x-6 gap-y-3 border-t border-line-soft py-4 lg:grid-cols-[minmax(12rem,1.2fr)_minmax(0,2fr)_7rem_8rem]"
          >
            <div role="cell" className="col-span-2 flex items-center gap-3 lg:col-span-1">
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-pill bg-accent-soft text-sm font-medium text-accent-text"
              >
                {initials(row.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink-heading">{row.name}</span>
                <span className="block text-xs text-ink-muted">
                  {row.patients} patient{row.patients === 1 ? "" : "s"}
                </span>
              </span>
            </div>
            <div role="cell" className="col-span-2 flex items-center gap-3 lg:col-span-1">
              <span aria-hidden className="h-2.5 flex-1 rounded-pill bg-subtle">
                <span
                  className="block h-full origin-left rounded-pill bg-chart-1 motion-safe:animate-grow-x"
                  style={{ width: `${share * 100}%`, animationDelay: `${index * 80}ms` }}
                />
              </span>
              <span className="w-24 text-right">
                <span className="font-mono text-ink-heading tabular-nums">{row.visits}</span>
                <span className="text-xs text-ink-muted">
                  {" "}
                  visit{row.visits === 1 ? "" : "s"}, {Math.round(share * 100)}%
                </span>
              </span>
            </div>
            <div role="cell" className="lg:text-right">
              <span className="text-xs text-ink-muted lg:hidden">Follow-ups </span>
              <span className="font-mono text-ink-heading tabular-nums">
                {Math.round(row.follow_up_rate * 100)}%
              </span>
            </div>
            <div role="cell" className="text-right">
              <span className="text-xs text-ink-muted lg:hidden">Consultation </span>
              <span className="font-mono text-ink-heading tabular-nums">
                {row.avg_consultation_minutes ?? "–"}
              </span>
              <span className="text-xs text-ink-muted"> of {slot} min</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
