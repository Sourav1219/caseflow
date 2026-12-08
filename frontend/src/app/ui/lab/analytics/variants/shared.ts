/** Helpers shared by the KPI design options in the analytics lab. */
import { getISODay, parseISO } from "date-fns";

import type { AnalyticsView, DayCount } from "@/components/analytics/view";

export type ChangeKind = "count" | "points" | "minutes";

const WORDS: Record<ChangeKind, [string, string]> = {
  count: ["more", "fewer"],
  points: ["higher", "lower"],
  minutes: ["longer", "shorter"],
};

/** "9 more", "1.9 pts lower", "No change": direction always in words, never colour alone. */
export function changeText(
  change: number,
  kind: ChangeKind,
): { direction: "up" | "down" | "same"; text: string } {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return { direction: "same", text: "No change" };
  const direction = rounded > 0 ? "up" : "down";
  const unit = kind === "points" ? " pts" : kind === "minutes" ? " min" : "";
  const amount = Math.abs(rounded).toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return { direction, text: `${amount}${unit} ${WORDS[kind][direction === "up" ? 0 : 1]}` };
}

export const isOpen = (view: AnalyticsView, day: DayCount) =>
  view.open_weekdays.includes(getISODay(parseISO(day.date)) - 1);

export const followUps = (view: AnalyticsView) => view.per_day.reduce((sum, day) => sum + day.follow_up, 0);

export const percent = (value: number, digits = 0) =>
  (value * 100).toLocaleString("en-IN", { maximumFractionDigits: digits });
