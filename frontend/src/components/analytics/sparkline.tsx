/**
 * DayBars: a tiny daily tally for the KPI ledger, one thin rounded bar per open day (closed days are
 * left out, so the weekly closing day doesn't read as a dip). The last day is drawn in full ink, the
 * rest a step lighter. Decorative: the figure above carries the number, the label names the series.
 */
import { cn } from "@/lib/utils";

export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <div role="img" aria-label={label} className="flex h-8 items-end gap-[3px]">
      {values.map((value, index) => (
        <span
          key={index}
          className={cn(
            "min-w-0 flex-1 origin-bottom rounded-t-[2px] motion-safe:animate-[cf-grow-y_420ms_cubic-bezier(0.16,1,0.3,1)_both]",
            value === 0
              ? "h-px bg-line-strong"
              : index === values.length - 1
                ? "bg-chart-1"
                : "bg-chart-1/45",
          )}
          style={{
            height: value === 0 ? undefined : `${Math.max(12, (value / max) * 100)}%`,
            animationDelay: `${index * 12}ms`,
          }}
        />
      ))}
    </div>
  );
}
