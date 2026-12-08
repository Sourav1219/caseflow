"use client";

/** Follow-up step 2: how each earlier complaint is now (Improved / Same / Worse / Resolved, with a
 * note), then any new complaints (the Phase 8 complaints step). Each part saves on its own. */
import { CheckIcon, MinusIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PROGRESS_STATUSES } from "@/lib/visits/clinical";
import type { ProgressStatus, VisitDetail } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

import { useAutosave } from "../autosave";
import { StepCard } from "../fields";
import { useSaveVisit } from "../use-visit";
import { ComplaintsStep } from "./complaints-step";

const ICONS = { IMPROVED: TrendingUpIcon, SAME: MinusIcon, WORSE: TrendingDownIcon, RESOLVED: CheckIcon };

interface Row {
  complaint_text: string;
  status: ProgressStatus;
  note: string;
}

export function ProgressStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const [rows, setRows] = useState<Row[]>(() =>
    (visit.complaint_progress ?? []).map((item) => ({
      complaint_text: item.complaint_text,
      status: item.status,
      note: item.note ?? "",
    })),
  );

  const update = (index: number, patch: Partial<Row>) => {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    setRows(next);
    schedule("complaint_progress", () => save({ complaint_progress: next }));
  };

  return (
    <div className="space-y-5">
      <StepCard
        title="Since the last visit"
        description="How is each earlier complaint now? Choose an answer for each, Same included."
      >
        {rows.length ? (
          <ul className="space-y-3">
            {rows.map((row, index) => (
              <li key={row.complaint_text} className="rounded-md border border-line-soft bg-card p-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="min-w-0 flex-1 font-medium text-ink-heading">{row.complaint_text}</p>
                  {row.status === "NEW" ? <Badge>New</Badge> : null}
                  <div
                    role="radiogroup"
                    aria-label={`Progress of ${row.complaint_text}`}
                    className="flex flex-wrap rounded-pill border border-line bg-card p-1"
                  >
                    {PROGRESS_STATUSES.map((option) => {
                      const Icon = ICONS[option.value];
                      const active = row.status === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => update(index, { status: option.value })}
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-xs font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active
                              ? "bg-subtle text-ink-heading shadow-highlight"
                              : "text-ink-muted hover:text-ink-heading",
                          )}
                        >
                          <Icon aria-hidden className="size-3.5" />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Input
                  aria-label={`Note about ${row.complaint_text}`}
                  placeholder="Note (optional)"
                  value={row.note}
                  onChange={(event) => update(index, { note: event.target.value })}
                  className="mt-2 h-9"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">Nothing was carried over from the last visit.</p>
        )}
      </StepCard>

      <ComplaintsStep
        visit={visit}
        title="New complaints"
        description="Anything that has started since the last visit."
        startEmpty
      />
    </div>
  );
}
