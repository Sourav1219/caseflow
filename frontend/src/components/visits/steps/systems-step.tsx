"use client";

/** Step 5: review of systems. Twelve system cards; each symptom is a tri-state chip (not asked /
 * present / absent), with a notes field, "All normal" and a count of positives. */
import { CheckCheckIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SHORT_NOTE_MAX } from "@/lib/validation";
import { ROS_SYSTEMS } from "@/lib/visits/clinical";
import { readRos, type RosData, type RosEntry, type VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { StepCard, TriStateChip, type TriState } from "../fields";
import { useSaveVisit } from "../use-visit";

const EMPTY: RosEntry = { positives: [], negatives: [], notes: "" };

export function SystemsStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const [data, setData] = useState<RosData>(() => {
    const saved = readRos(visit.review_of_systems);
    return Object.fromEntries(ROS_SYSTEMS.map((system) => [system.key, saved[system.key] ?? EMPTY]));
  });

  const setSystem = (key: string, entry: RosEntry) => {
    const next = { ...data, [key]: entry };
    setData(next);
    // The server merges per system, so only this system is sent.
    schedule(`ros-${key}`, () => save({ review_of_systems: { data: { [key]: entry } } }));
  };

  const totalPositives = Object.values(data).reduce((sum, entry) => sum + entry.positives.length, 0);

  return (
    <StepCard
      title="Review of systems"
      description="Click a symptom: present, then absent, then back to not asked."
      action={
        <Badge variant={totalPositives ? "urgent" : "secondary"}>{totalPositives} positive in total</Badge>
      }
    >
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {ROS_SYSTEMS.map((system) => {
          const entry = data[system.key] ?? EMPTY;
          const symptoms = [...new Set([...system.symptoms, ...entry.positives, ...entry.negatives])];
          const stateOf = (symptom: string): TriState =>
            entry.positives.includes(symptom)
              ? "present"
              : entry.negatives.includes(symptom)
                ? "absent"
                : null;
          const setState = (symptom: string, state: TriState) =>
            setSystem(system.key, {
              ...entry,
              positives:
                state === "present"
                  ? [...entry.positives.filter((s) => s !== symptom), symptom]
                  : entry.positives.filter((s) => s !== symptom),
              negatives:
                state === "absent"
                  ? [...entry.negatives.filter((s) => s !== symptom), symptom]
                  : entry.negatives.filter((s) => s !== symptom),
            });
          return (
            <section
              key={system.key}
              aria-labelledby={`ros-${system.key}`}
              className="rounded-md border border-line-soft bg-card p-4"
            >
              <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
                <h4 id={`ros-${system.key}`} className="text-sm font-medium text-ink-heading">
                  {system.label}
                </h4>
                {entry.positives.length ? (
                  <Badge variant="urgent" className="tabular-nums">
                    {entry.positives.length} positive
                  </Badge>
                ) : null}
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => setSystem(system.key, { ...entry, positives: [], negatives: symptoms })}
                >
                  <CheckCheckIcon /> All normal
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {symptoms.map((symptom) => (
                  <TriStateChip
                    key={symptom}
                    label={symptom}
                    state={stateOf(symptom)}
                    onChange={(state) => setState(symptom, state)}
                  />
                ))}
              </div>
              <Input
                aria-label={`${system.label} notes`}
                maxLength={SHORT_NOTE_MAX}
                placeholder="Notes"
                value={entry.notes}
                onChange={(event) => setSystem(system.key, { ...entry, notes: event.target.value })}
                className="mt-3 h-9"
              />
            </section>
          );
        })}
      </div>
    </StepCard>
  );
}
