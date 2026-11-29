"use client";

/** Step 3: history of present illness. OLDCARTS fields, pain score with the animated face, associated
 * symptoms as chips, treatments tried, a narrative, and the body map (saved in examination.body_map). */
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { ChoiceChips } from "@/components/app/choice-chips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ASSOCIATED_SYMPTOMS } from "@/lib/visits/clinical";
import { readExamination, type BodyPoint, type VisitDetail } from "@/lib/visits/types";

import { useAutosave } from "../autosave";
import { BodyMap } from "../body-map";
import { DictationTextarea } from "../dictation";
import { StepCard } from "../fields";
import { PainScale } from "../pain-scale";
import { useSaveVisit } from "../use-visit";

const OLDCARTS = [
  { key: "onset", label: "Onset", placeholder: "Sudden, gradual; when it began" },
  { key: "location", label: "Location", placeholder: "Where exactly" },
  { key: "duration_text", label: "Duration", placeholder: "How long each episode lasts" },
  { key: "character", label: "Character", placeholder: "Dull, sharp, burning, colicky…" },
  { key: "aggravating_factors", label: "Aggravating factors", placeholder: "What makes it worse" },
  { key: "relieving_factors", label: "Relieving factors", placeholder: "What makes it better" },
  { key: "radiation", label: "Radiation", placeholder: "Does it spread anywhere" },
  { key: "timing", label: "Timing", placeholder: "Constant, intermittent, time of day" },
] as const;

type TextKey = (typeof OLDCARTS)[number]["key"] | "treatments_tried" | "narrative";

const splitSymptoms = (text: string) =>
  text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export function PresentIllnessStep({ visit }: { visit: VisitDetail }) {
  const { schedule } = useAutosave();
  const save = useSaveVisit(visit.id);
  const saved = visit.present_illness;

  const [text, setText] = useState<Record<TextKey, string>>(() => ({
    onset: saved?.onset ?? "",
    location: saved?.location ?? "",
    duration_text: saved?.duration_text ?? "",
    character: saved?.character ?? "",
    aggravating_factors: saved?.aggravating_factors ?? "",
    relieving_factors: saved?.relieving_factors ?? "",
    radiation: saved?.radiation ?? "",
    timing: saved?.timing ?? "",
    treatments_tried: saved?.treatments_tried ?? "",
    narrative: saved?.narrative ?? "",
  }));
  const [severity, setSeverity] = useState<number | null>(saved?.severity ?? null);
  const [symptoms, setSymptoms] = useState<string[]>(() => splitSymptoms(saved?.associated_symptoms ?? ""));
  const [custom, setCustom] = useState("");
  const [points, setPoints] = useState<BodyPoint[]>(() => readExamination(visit.examination).body_map);

  const commit = (next: {
    text?: Record<TextKey, string>;
    severity?: number | null;
    symptoms?: string[];
  }) => {
    const nextText = next.text ?? text;
    const nextSeverity = next.severity === undefined ? severity : next.severity;
    const nextSymptoms = next.symptoms ?? symptoms;
    if (next.text) setText(next.text);
    if (next.severity !== undefined) setSeverity(next.severity);
    if (next.symptoms) setSymptoms(next.symptoms);
    schedule("present_illness", () =>
      save({
        present_illness: {
          ...nextText,
          severity: nextSeverity,
          associated_symptoms: nextSymptoms.join(", "),
        },
      }),
    );
  };

  const setField = (key: TextKey, value: string) => commit({ text: { ...text, [key]: value } });

  const options = [...new Set([...ASSOCIATED_SYMPTOMS, ...symptoms])].map((item) => ({
    value: item,
    label: item,
  }));
  const addCustom = () => {
    const item = custom.trim();
    if (!item) return;
    if (!symptoms.includes(item)) commit({ symptoms: [...symptoms, item] });
    setCustom("");
  };

  const changePoints = (next: BodyPoint[]) => {
    setPoints(next);
    schedule("body_map", () => save({ examination: { body_map: next } }));
  };

  return (
    <div className="space-y-5">
      <StepCard
        title="Present illness"
        description="OLDCARTS: onset, location, duration, character, aggravating and relieving factors, radiation, timing."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {OLDCARTS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`hpi-${field.key}`} className="text-ink-body">
                {field.label}
              </Label>
              <Input
                id={`hpi-${field.key}`}
                placeholder={field.placeholder}
                value={text[field.key]}
                onChange={(event) => setField(field.key, event.target.value)}
              />
            </div>
          ))}
        </div>
      </StepCard>

      <StepCard title="Pain score" description="How bad is it now, from 0 (none) to 10 (worst possible)?">
        <PainScale value={severity} onChange={(value) => commit({ severity: value })} />
      </StepCard>

      <StepCard title="Associated symptoms and treatment so far">
        <ChoiceChips
          label="Associated symptoms"
          options={options}
          value={symptoms}
          onChange={(next) => commit({ symptoms: next })}
          showCount
        />
        <div className="mt-3 flex max-w-sm gap-2">
          <Input
            aria-label="Add another symptom"
            placeholder="Another symptom"
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addCustom} disabled={!custom.trim()}>
            <PlusIcon /> Add
          </Button>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="hpi-treatments" className="text-ink-body">
              Treatments tried
            </Label>
            <DictationTextarea
              id="hpi-treatments"
              rows={4}
              placeholder="Medicines taken, home remedies, earlier consultations"
              value={text.treatments_tried}
              onValueChange={(value) => setField("treatments_tried", value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="hpi-narrative" className="text-ink-body">
              Narrative
            </Label>
            <DictationTextarea
              id="hpi-narrative"
              rows={4}
              placeholder="The story in your own words"
              value={text.narrative}
              onValueChange={(value) => setField("narrative", value)}
            />
          </div>
        </div>
      </StepCard>

      <StepCard title="Body map" description="Where does it hurt? Mark each place and give it a pain score.">
        <BodyMap points={points} onChange={changePoints} />
      </StepCard>
    </div>
  );
}
