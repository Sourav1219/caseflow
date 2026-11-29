"use client";

/**
 * The Visits tab: completed visits as cards on a vertical line. Cards fade and slide in as they scroll
 * into view and the line fills as you scroll. Tick two to compare them.
 * Line technique from Skiper UI "skiper19 Svg follow scroll" (motion useScroll driving the line's
 * length), https://skiper-ui.com, free tier with attribution; same adaptation as the landing page's
 * how-it-works, kept subtle for the app. Reduced motion: line drawn, cards already in place.
 */
import { GitCompareArrowsIcon, HistoryIcon } from "lucide-react";
import { motion, useScroll } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { usePrefersReducedMotion } from "@/lib/motion";
import { usePatientAccess } from "@/lib/patients/access";
import { formatDate } from "@/lib/patients/format";
import type { VisitSummary } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

import { usePatientVisits } from "./use-visit";

export function VisitTimeline({ patientId }: { patientId: number }) {
  const visits = usePatientVisits(patientId);

  if (visits.isPending)
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 rounded-lg" />
        <Skeleton className="h-28 rounded-lg" />
      </div>
    );
  if (visits.isError) return <p className="text-sm text-status-urgent-text">{visits.error.detail}</p>;
  if (!visits.data.length)
    return (
      <Empty className="rounded-lg border border-line bg-card py-14">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HistoryIcon aria-hidden />
          </EmptyMedia>
          <EmptyTitle>No completed visits yet</EmptyTitle>
          <EmptyDescription>A visit appears here once its case is completed.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  return <Timeline patientId={patientId} visits={visits.data} />;
}

function Timeline({ patientId, visits }: { patientId: number; visits: VisitSummary[] }) {
  const access = usePatientAccess();
  const reduced = usePrefersReducedMotion();
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 80%", "end 80%"] });
  const [picked, setPicked] = useState<number[]>([]);
  const toggle = (id: number) =>
    setPicked((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id].slice(-2)));

  return (
    <div className="space-y-4">
      {visits.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-3 shadow-highlight">
          <p className="text-sm text-ink-muted" aria-live="polite">
            {picked.length === 2
              ? "Two visits selected."
              : `Tick two visits to compare them (${picked.length} of 2).`}
          </p>
          {picked.length === 2 ? (
            <Button asChild size="sm">
              <Link href={access.compare(patientId, picked[0], picked[1])}>
                <GitCompareArrowsIcon /> Compare
              </Link>
            </Button>
          ) : (
            <Button size="sm" disabled>
              <GitCompareArrowsIcon /> Compare
            </Button>
          )}
        </div>
      ) : null}

      <ol ref={listRef} className="relative space-y-4 overflow-x-clip pl-8">
        <span aria-hidden className="absolute top-6 bottom-6 left-[11px] w-0.5 rounded-full bg-line" />
        <motion.span
          aria-hidden
          className="absolute top-6 bottom-6 left-[11px] w-0.5 origin-top rounded-full bg-accent-text"
          style={{ scaleY: reduced ? 1 : scrollYProgress }}
        />
        {visits.map((visit) => {
          const selected = picked.includes(visit.id);
          const date = formatDate(visit.completed_at ?? visit.started_at);
          const followUp = visit.visit_type === "FOLLOW_UP";
          return (
            <li key={visit.id} className="relative">
              {/* Opaque base so the line doesn't show through the node in dark mode */}
              <span
                aria-hidden
                className="absolute top-5 -left-8 grid size-6 place-items-center rounded-full bg-paper"
              >
                <span className="size-3 rounded-full border-2 border-accent-text bg-card" />
              </span>
              <motion.article
                key={reduced ? "still" : "moving"}
                initial={reduced ? false : { opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "rounded-lg border bg-card p-4 shadow-highlight sm:p-5",
                  selected ? "border-accent-text" : "border-line",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl text-ink-heading">{date}</h3>
                  <Badge variant={followUp ? "secondary" : "default"}>{followUp ? "Follow-up" : "New"}</Badge>
                  <span className="text-sm text-ink-muted">{visit.doctor_name}</span>
                  {visits.length > 1 ? (
                    <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                      <Checkbox
                        checked={selected}
                        onCheckedChange={() => toggle(visit.id)}
                        aria-label={`Select the visit of ${date} to compare`}
                      />
                      Compare
                    </label>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {visit.complaints.slice(0, 4).map((complaint) => (
                    <Badge key={complaint} variant="outline">
                      {complaint}
                    </Badge>
                  ))}
                  {visit.complaints.length > 4 ? (
                    <span className="text-xs text-ink-muted">+{visit.complaints.length - 4} more</span>
                  ) : null}
                  {visit.complaints.length ? null : (
                    <span className="text-sm text-ink-muted">No ongoing complaints</span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  <p className="min-w-0 text-sm text-ink-body">
                    <span className="text-ink-muted">Diagnosis: </span>
                    {visit.diagnoses.map((item) => item.description).join(", ") || "none"}
                  </p>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={access.visit(visit.id)} aria-label={`Open the record of ${date}`}>
                      Open record <ArrowIcon />
                    </Link>
                  </Button>
                </div>
              </motion.article>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
