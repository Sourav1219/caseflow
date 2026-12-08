"use client";

/** Small building blocks shared by the wizard steps. */
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Flag } from "@/lib/visits/clinical";
import { cn } from "@/lib/utils";

export function StepCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-lg border border-line bg-card p-5 shadow-highlight sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-ink-heading">{title}</h3>
          {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A labelled input whose border turns ochre (warn) or coral (alert) with a hint underneath. */
export function MeasureField({
  id,
  label,
  unit,
  value,
  onChange,
  flag: clinicalFlag,
  error,
  step,
  min,
  max,
  className,
}: {
  id: string;
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  flag?: Flag;
  /** A value that can't be saved (outside VITAL_LIMITS); shown instead of the clinical flag. */
  error?: string;
  step?: string;
  min?: number;
  max?: number;
  className?: string;
}) {
  const hintId = `${id}-hint`;
  const flag: Flag | undefined = error ? { tone: "alert", hint: error } : clinicalFlag;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="block text-ink-body">
        <span>
          {label}
          {unit ? <span className="font-normal text-ink-muted"> ({unit})</span> : null}
        </span>
      </Label>
      <Input
        id={id}
        inputMode="decimal"
        type="number"
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={flag?.tone === "alert" || undefined}
        aria-describedby={flag ? hintId : undefined}
        className={cn(
          "font-mono",
          flag?.tone === "warn" && "border-status-waiting-text bg-status-waiting-bg/50",
          flag?.tone === "alert" && "border-status-urgent-text bg-status-urgent-bg/50",
        )}
      />
      {flag ? (
        <p
          id={hintId}
          role={error ? "alert" : undefined}
          className={cn(
            "text-xs",
            flag.tone === "warn" ? "text-status-waiting-text" : "text-status-urgent-text",
          )}
        >
          {flag.hint}
        </p>
      ) : null}
    </div>
  );
}

export type TriState = "present" | "absent" | null;

const NEXT: Record<string, TriState> = { null: "present", present: "absent", absent: null };

/** Click cycles: not asked → present → absent → not asked. Icon and label, never colour alone. */
export function TriStateChip({
  label,
  state,
  onChange,
  emptyWord = "not asked",
}: {
  label: string;
  state: TriState;
  onChange: (next: TriState) => void;
  /** What "neither" means here (e.g. "not examined"). */
  emptyWord?: string;
}) {
  const word = state === "present" ? "present" : state === "absent" ? "absent" : emptyWord;
  return (
    <button
      type="button"
      onClick={() => onChange(NEXT[String(state)])}
      aria-label={`${label}: ${word}. Click to change.`}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-xs transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        state === "present" && "border-transparent bg-status-urgent-bg text-status-urgent-text",
        state === "absent" && "border-transparent bg-status-active-bg text-status-active-text",
        state === null && "border-line-strong bg-card text-ink-muted hover:bg-subtle",
      )}
    >
      {state === "present" ? (
        <CheckIcon className="size-3.5" />
      ) : state === "absent" ? (
        <XIcon className="size-3.5" />
      ) : (
        <MinusIcon className="size-3.5" />
      )}
      {label}
    </button>
  );
}

/** A native select styled like our inputs (fast and fully accessible for short option lists). */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 rounded-sm border border-line-strong bg-subtle px-3 text-sm text-ink-body outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        className,
      )}
    />
  );
}
