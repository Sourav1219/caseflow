"use client";

/** Step 6: examination. General signs as tri-state toggles plus notes, systemic examination per
 * system, and the body map from step 3 shown read-only for reference. */
import { useState } from "react";

import { Label } from "@/components/ui/label";
import { GENERAL_SIGNS, SYSTEMIC_EXAMS } from "@/lib/visits/clinical";
import { readExamination, type GeneralFindings, type VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { BodyMap } from "../body-map";
import { DictationTextarea } from "../dictation";
import { StepCard, TriStateChip, type TriState } from "../fields";
import { useSaveVisit } from "../use-visit";

export function ExaminationStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const saved = readExamination(visit.examination);
  const [findings, setFindings] = useState<GeneralFindings>(saved.general_findings);
  const [general, setGeneral] = useState(saved.general_examination);
  const [systemic, setSystemic] = useState<Record<string, string>>(saved.systemic_examination);

  const commit = (next: {
    findings?: GeneralFindings;
    general?: string;
    systemic?: Record<string, string>;
  }) => {
    const nextFindings = next.findings ?? findings;
    const nextGeneral = next.general ?? general;
    const nextSystemic = next.systemic ?? systemic;
    if (next.findings) setFindings(next.findings);
    if (next.general !== undefined) setGeneral(next.general);
    if (next.systemic) setSystemic(next.systemic);
    schedule("examination", () =>
      save({
        examination: {
          general_findings: nextFindings,
          general_examination: nextGeneral,
          systemic_examination: nextSystemic,
        },
      }),
    );
  };

  const stateOf = (key: string): TriState =>
    findings[key] === true ? "present" : findings[key] === false ? "absent" : null;

  return (
    <div className="space-y-5">
      <StepCard
        title="General examination"
        description="Click a sign: present, then absent, then not examined."
      >
        <div className="flex flex-wrap gap-2">
          {GENERAL_SIGNS.map((sign) => (
            <TriStateChip
              key={sign.key}
              label={sign.label}
              state={stateOf(sign.key)}
              emptyWord="not examined"
              onChange={(state) =>
                commit({ findings: { ...findings, [sign.key]: state === null ? null : state === "present" } })
              }
            />
          ))}
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="exam-general" className="text-ink-body">
            Notes
          </Label>
          <DictationTextarea
            id="exam-general"
            rows={3}
            placeholder="Built, nourishment, hydration, other general findings"
            value={general}
            onValueChange={(value) => commit({ general: value })}
          />
        </div>
      </StepCard>

      <StepCard title="Systemic examination">
        <div className="grid gap-4 lg:grid-cols-2">
          {SYSTEMIC_EXAMS.map((system) => (
            <div key={system.key} className="space-y-1.5">
              <Label htmlFor={`exam-${system.key}`} className="text-ink-body">
                {system.label}
              </Label>
              <DictationTextarea
                id={`exam-${system.key}`}
                rows={2}
                placeholder={system.placeholder}
                value={systemic[system.key] ?? ""}
                onValueChange={(value) => commit({ systemic: { ...systemic, [system.key]: value } })}
              />
            </div>
          ))}
        </div>
      </StepCard>

      <StepCard title="Body map" description="From the present illness (read-only here).">
        <BodyMap points={saved.body_map} readOnly />
      </StepCard>
    </div>
  );
}
