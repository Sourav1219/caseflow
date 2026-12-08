"use client";

/**
 * ClinicCard: the clinic's name, tagline, address, phone and email as a card that reads like the
 * letterhead. Any line becomes a field when clicked (or focused and Enter pressed); Enter or leaving
 * the field keeps the change, Esc cancels. The logo circle picks a new logo; "Remove logo" clears it.
 * Errors show under the line they belong to.
 */
import { ImageIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

export interface ClinicDetails {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
}

type Field = keyof ClinicDetails;

export function CardLine({
  label,
  value,
  error,
  onChange,
  className,
  multiline,
  type = "text",
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  className?: string;
  multiline?: boolean;
  type?: "text" | "tel" | "email";
}) {
  const [editing, setEditing] = useState(false);
  // Esc cancels; the blur that follows when the field goes away must not save what was typed.
  const cancelled = useRef(false);
  const start = () => {
    cancelled.current = false;
    setEditing(true);
  };
  const cancel = () => {
    cancelled.current = true;
    setEditing(false);
  };
  const field = cn(
    "w-full rounded-sm border bg-subtle px-2 py-1 text-ink-heading shadow-[var(--focus-ring)] outline-none",
    error ? "border-status-urgent-text" : "border-sage",
  );
  const done = (next: string) => {
    if (!cancelled.current) onChange(next.trim());
    setEditing(false);
  };
  return (
    <div>
      {editing ? (
        multiline ? (
          <textarea
            autoFocus
            aria-label={label}
            rows={2}
            defaultValue={value}
            onBlur={(event) => done(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && cancel()}
            className={cn(field, "resize-none text-sm")}
          />
        ) : (
          <input
            autoFocus
            aria-label={label}
            type={type}
            defaultValue={value}
            onBlur={(event) => done(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") cancel();
            }}
            className={cn(field, className)}
          />
        )
      ) : (
        <button
          type="button"
          onClick={start}
          aria-label={`${label}: ${value || "not set"}. Edit`}
          className={cn(
            "group -mx-2 flex w-[calc(100%+1rem)] items-start justify-between gap-2 rounded-sm px-2 py-1 text-left transition-colors outline-none hover:bg-subtle focus-visible:shadow-[var(--focus-ring)]",
            className,
          )}
        >
          <span className={cn("min-w-0 break-words whitespace-pre-line", !value && "text-ink-muted")}>
            {value || `Add ${label.toLowerCase()}`}
          </span>
          <PencilIcon
            aria-hidden
            className="mt-1 size-3.5 shrink-0 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </button>
      )}
      {error ? <p className="mt-0.5 text-xs text-status-urgent-text">{error}</p> : null}
    </div>
  );
}

export function ClinicCard({
  details,
  errors,
  logo,
  onChange,
  onPickLogo,
  onRemoveLogo,
}: {
  details: ClinicDetails;
  errors: Partial<Record<Field, string>>;
  logo: string | null;
  onChange: (patch: Partial<ClinicDetails>) => void;
  onPickLogo: (file: File) => void;
  onRemoveLogo: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="rounded-lg border border-line bg-card p-5 shadow-card">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => file.current?.click()}
          aria-label={logo ? "Replace the logo" : "Add a logo"}
          className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-pill border border-dashed border-line-strong text-ink-muted transition-colors outline-none hover:border-sage hover:text-ink-heading focus-visible:shadow-[var(--focus-ring)]"
        >
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- an object URL or the session-protected logo
            <img src={logo} alt="Clinic logo" className="size-full object-contain p-1.5" />
          ) : (
            <ImageIcon aria-hidden className="size-5" />
          )}
        </button>
        {logo ? (
          <button
            type="button"
            onClick={onRemoveLogo}
            className="inline-flex items-center gap-1 rounded-sm text-xs text-ink-muted hover:text-ink-heading"
          >
            <Trash2Icon aria-hidden className="size-3.5" /> Remove logo
          </button>
        ) : (
          <span className="text-xs text-ink-muted">Logo: PNG, JPG or WebP, up to 2 MB</span>
        )}
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) onPickLogo(picked);
            event.target.value = "";
          }}
        />
      </div>

      <div className="mt-3 space-y-0.5">
        <CardLine
          label="Name"
          value={details.name}
          error={errors.name}
          onChange={(name) => onChange({ name })}
          className="font-display text-2xl leading-tight text-ink-heading"
        />
        <CardLine
          label="Tagline"
          value={details.tagline}
          error={errors.tagline}
          onChange={(tagline) => onChange({ tagline })}
          className="text-sm text-ink-body"
        />
      </div>
      <div className="mt-3 space-y-0.5 border-t border-line-soft pt-3 text-sm text-ink-body">
        <CardLine
          label="Address"
          value={details.address}
          error={errors.address}
          onChange={(address) => onChange({ address })}
          multiline
        />
        <CardLine
          label="Phone"
          value={details.phone}
          error={errors.phone}
          type="tel"
          onChange={(phone) => onChange({ phone })}
          className="font-mono text-[13px]"
        />
        <CardLine
          label="Email"
          value={details.email}
          error={errors.email}
          type="email"
          onChange={(email) => onChange({ email })}
        />
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        Click any line to change it. This is how it prints on prescriptions.
      </p>
    </div>
  );
}
