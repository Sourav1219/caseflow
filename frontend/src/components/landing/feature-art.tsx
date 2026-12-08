/**
 * Small looping illustrations for the feature tiles. Decorative (the tile text says the same thing),
 * built from theme tokens and real Badge styles, animated with transform-only CSS loops that stop
 * for reduced motion and pause while the grid is off screen (see FeaturesBento).
 */
import {
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  MoonIcon,
  StethoscopeIcon,
  SunIcon,
  UserCheckIcon,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { CASE_STEPS, type FeatureId } from "./content";

function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("relative flex size-full items-center justify-center overflow-hidden p-5", className)}
    >
      {children}
    </div>
  );
}

function WizardArt() {
  return (
    <Stage className="flex-col items-stretch justify-center gap-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono text-ink-muted">Step 3 of {CASE_STEPS.length}</span>
        <span className="font-medium text-ink-heading">Present illness</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-pill bg-line">
        <div className="h-full origin-left animate-fill-x rounded-pill bg-sage" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CASE_STEPS.map((step, i) => (
          <span
            key={step}
            className={cn(
              "animate-wave rounded-pill border px-2.5 py-1 text-[11px]",
              i === 2
                ? "border-transparent bg-accent-soft text-accent-text"
                : i < 2
                  ? "border-line bg-card text-ink-body"
                  : "border-line-soft bg-card text-ink-muted",
            )}
            style={{ animationDelay: `${i * 0.15}s` }}
          >
            {i < 2 ? <CheckIcon className="mr-1 inline size-3" /> : null}
            {step}
          </span>
        ))}
      </div>
    </Stage>
  );
}

function BodyMapArt() {
  return (
    <Stage className="gap-4">
      <svg viewBox="0 0 100 200" className="h-full max-h-56">
        <circle cx="50" cy="18" r="11" className="fill-card stroke-line-strong" strokeWidth="1.5" />
        <path
          d="M38 34h24q10 0 12 10l8 46q1 5-4 6q-4 1-5-4l-7-36v38l4 66q0 6-6 6q-5 0-6-5l-6-58l-6 58q-1 5-6 5q-6 0-6-6l4-66v-38l-7 36q-1 5-5 4q-5-1-4-6l8-46q2-10 12-10z"
          className="fill-card stroke-line-strong"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle
          cx="50"
          cy="72"
          r="7"
          className="origin-center animate-ping fill-clay/40 [transform-box:fill-box]"
        />
        <circle cx="50" cy="72" r="3.5" className="fill-clay" />
      </svg>
      <Badge variant="alert" className="absolute right-4 bottom-4">
        Epigastric · pain 4/10
      </Badge>
    </Stage>
  );
}

function TimelineArt() {
  const rows = [
    {
      date: "12 Mar",
      badge: (
        <Badge variant="done">
          <CheckIcon />
          First visit
        </Badge>
      ),
    },
    {
      date: "19 Mar",
      badge: (
        <Badge variant="success">
          <CheckIcon />
          Better
        </Badge>
      ),
    },
    {
      date: "02 Apr",
      badge: (
        <Badge variant="warning">
          <ClockIcon />
          Booked
        </Badge>
      ),
    },
  ];
  return (
    <Stage className="justify-start">
      <div className="relative ml-2 flex flex-col gap-4 border-l border-line-strong pl-5">
        <span
          className="absolute top-1 -left-[5px] size-2.5 animate-travel rounded-full bg-sage"
          style={{ "--travel": "5.5rem" } as CSSProperties}
        />
        {rows.map((row) => (
          <div key={row.date} className="flex items-center gap-3 text-xs">
            <span className="w-12 font-mono text-ink-muted">{row.date}</span>
            {row.badge}
          </div>
        ))}
      </div>
    </Stage>
  );
}

function PdfArt() {
  return (
    <Stage>
      <div className="relative h-36 w-28 -rotate-3 rounded-md border border-line bg-card p-3 shadow-card">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl leading-none text-ink-heading">℞</span>
          <span className="h-1.5 w-10 rounded-pill bg-line" />
        </div>
        <div className="mt-3 space-y-2">
          {[0.9, 0.7, 0.8, 0.55].map((width, i) => (
            <div
              key={i}
              className="h-1.5 overflow-hidden rounded-pill bg-line-soft"
              style={{ width: `${width * 100}%` }}
            >
              <div
                className="h-full origin-left animate-fill-x bg-sage/70"
                style={{ animationDelay: `${i * 0.2}s` }}
              />
            </div>
          ))}
        </div>
      </div>
      <Badge className="absolute right-6 bottom-5 animate-bob">
        <FileTextIcon />
        PDF
      </Badge>
    </Stage>
  );
}

function QueueArt() {
  const rows = [
    {
      token: "T-07",
      badge: (
        <Badge variant="warning">
          <ClockIcon />
          Waiting
        </Badge>
      ),
    },
    {
      token: "T-08",
      badge: (
        <Badge variant="success">
          <UserCheckIcon />
          Vitals done
        </Badge>
      ),
    },
    {
      token: "T-09",
      badge: (
        <Badge>
          <StethoscopeIcon />
          In consultation
        </Badge>
      ),
    },
    {
      token: "T-10",
      badge: (
        <Badge variant="secondary">
          <CheckIcon />
          Checked in
        </Badge>
      ),
    },
  ];
  const list = (copy: boolean) => (
    <div className="flex flex-col gap-2 pb-2" aria-hidden={copy || undefined}>
      {rows.map((row) => (
        <div
          key={row.token}
          className="flex items-center justify-between gap-3 rounded-md border border-line bg-card px-3 py-2"
        >
          <span className="font-mono text-xs text-ink-heading">{row.token}</span>
          {row.badge}
        </div>
      ))}
    </div>
  );
  return (
    <Stage className="items-start">
      <div className="h-full w-full max-w-60 overflow-hidden">
        <div className="animate-scroll-y">
          {list(false)}
          {list(true)}
        </div>
      </div>
    </Stage>
  );
}

function PortalArt() {
  return (
    <Stage>
      <div className="relative h-40 w-24 overflow-hidden rounded-[1.25rem] border-2 border-line-strong bg-card p-2">
        <div className="mx-auto h-1 w-8 rounded-pill bg-line-strong" />
        <div className="mt-2 animate-drop rounded-md border border-line bg-subtle p-2">
          <p className="text-[9px] leading-tight font-medium text-ink-heading">Prescription ready</p>
          <p className="text-[8px] leading-tight text-ink-muted">Visit of 19 Mar</p>
        </div>
        <div className="mt-2 space-y-1.5">
          <div className="h-1.5 w-full rounded-pill bg-line" />
          <div className="h-1.5 w-3/4 rounded-pill bg-line" />
          <div className="h-1.5 w-5/6 rounded-pill bg-line" />
        </div>
      </div>
    </Stage>
  );
}

function AuditArt() {
  const rows = [
    ["09:41", "dr_mehta", "VIEW", "PCT-2026-0042"],
    ["09:43", "reception", "UPDATE", "vitals"],
    ["09:52", "dr_mehta", "CREATE", "prescription"],
    ["10:05", "admin_demo", "LOGIN", "—"],
    ["10:11", "dr_iyer", "VIEW", "PCT-2026-0017"],
  ];
  const list = (copy: boolean) => (
    <div className="flex flex-col gap-1.5 pb-1.5" aria-hidden={copy || undefined}>
      {rows.map(([time, user, action, target]) => (
        <p
          key={`${time}-${user}`}
          className="flex gap-2 font-mono text-[11px] whitespace-nowrap text-ink-muted"
        >
          <span>{time}</span>
          <span className="text-ink-heading">{user}</span>
          <span className="text-accent-text">{action}</span>
          <span>{target}</span>
        </p>
      ))}
    </div>
  );
  return (
    <Stage className="items-start justify-start">
      <div className="h-full overflow-hidden">
        <div className="animate-scroll-y [animation-duration:9s]">
          {list(false)}
          {list(true)}
        </div>
      </div>
    </Stage>
  );
}

function ThemesArt() {
  const card = (
    <div className="flex h-full flex-col gap-2 rounded-md border border-line bg-card p-3">
      <span className="font-display text-base leading-none text-ink-heading">Asha Rao</span>
      <span className="font-mono text-[10px] text-ink-muted">PCT-2026-0042</span>
      <Badge variant="urgent" className="mt-auto">
        Allergy
      </Badge>
    </div>
  );
  return (
    <Stage className="flex-col gap-3">
      <div className="relative h-28 w-40 overflow-hidden rounded-md">
        <div className="absolute inset-0 bg-paper p-2">{card}</div>
        <div className="dark absolute inset-0 animate-swap-x bg-paper p-2">{card}</div>
      </div>
      <div className="flex items-center gap-2 text-ink-muted">
        <SunIcon className="size-3.5" />
        <span className="relative h-5 w-10 rounded-pill border border-line-strong bg-subtle">
          <span className="absolute top-0.5 left-0.5 size-3.5 animate-knob rounded-full bg-sage" />
        </span>
        <MoonIcon className="size-3.5" />
      </div>
    </Stage>
  );
}

export const FEATURE_ART: Record<FeatureId, () => ReactNode> = {
  wizard: WizardArt,
  "body-map": BodyMapArt,
  timeline: TimelineArt,
  pdf: PdfArt,
  queue: QueueArt,
  portal: PortalArt,
  audit: AuditArt,
  themes: ThemesArt,
};
