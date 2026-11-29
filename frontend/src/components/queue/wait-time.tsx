"use client";

/** How long someone has waited, ticking live. */
import { useNow } from "@/hooks/use-now";

export function minutesBetween(from: string, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - new Date(from).getTime()) / 60_000));
}

export function formatWait(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/** Live while `until` is empty; fixed once the wait ended. */
export function WaitTime({
  since,
  until,
  className,
}: {
  since: string | null;
  until?: string | null;
  className?: string;
}) {
  const now = useNow(10_000);
  if (!since) return null;
  const end = until ? new Date(until) : now;
  if (!end) return <span className={className}>&nbsp;</span>;
  return <span className={className}>{formatWait(minutesBetween(since, end))}</span>;
}
