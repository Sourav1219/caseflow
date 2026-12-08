"use client";

/**
 * TopRegister: the period's most common complaints or diagnoses as a ranked register (a list, not a
 * chart): rank, name in full (no truncated axis labels), count, a thin share bar under the name, and
 * how it moved against the previous period ("New" when it wasn't in that list). The bars grow once.
 */
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import type { TopRow } from "./view";

function Movement({ now, before }: { now: number; before: number | undefined }) {
  if (before === undefined) {
    return (
      <span className="rounded-pill bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent-text">
        New
      </span>
    );
  }
  const change = now - before;
  if (change === 0) return <span className="text-[11px] text-ink-muted">same</span>;
  const Icon = change > 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span className="flex items-center gap-0.5 text-[11px] text-ink-muted">
      <Icon className="size-3" aria-hidden />
      {Math.abs(change)}
      <span className="sr-only">{change > 0 ? "more" : "fewer"} than the previous period</span>
    </span>
  );
}

export function TopRegister({
  rows,
  previous,
  limit = 8,
}: {
  rows: TopRow[];
  previous: TopRow[];
  limit?: number;
}) {
  const before = new Map(previous.map((row) => [row.label.toLowerCase(), row.count]));
  const shown = rows.slice(0, limit);
  const max = Math.max(1, ...shown.map((row) => row.count));
  return (
    <ol className="divide-y divide-line-soft">
      {shown.map((row, index) => (
        <li
          key={row.label}
          className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 first:pt-0 last:pb-0"
        >
          <span className="pt-px font-mono text-xs text-ink-muted tabular-nums">{index + 1}</span>
          <div className="min-w-0">
            <p className={cn("text-sm leading-snug text-ink-heading", index === 0 && "font-medium")}>
              {row.label}
            </p>
            <span aria-hidden className="mt-1.5 block h-1.5 rounded-pill bg-subtle">
              <span
                className="block h-full origin-left rounded-pill bg-chart-1 motion-safe:animate-grow-x"
                style={{ width: `${(row.count / max) * 100}%`, animationDelay: `${index * 50}ms` }}
              />
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="font-mono text-sm text-ink-heading tabular-nums">{row.count}</span>
            <Movement now={row.count} before={before.get(row.label.toLowerCase())} />
          </div>
        </li>
      ))}
    </ol>
  );
}
