"use client";

/**
 * A mock app window showing a stylised case-wizard screen, built from the real UI components
 * (Card styles, Badge, Progress, Input, Textarea, ChoiceChips, Button). It tilts back flat as it
 * scrolls into view: Skiper UI "skiper28 3D perspective text" technique (rotateX in perspective,
 * driven by scroll; https://skiper-ui.com, free tier, attribution required), applied to the window. It is a picture of the product, so it is exposed as one image with a
 * description and made `inert` (nothing inside can be focused or clicked). Demo data only.
 */
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon } from "lucide-react";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

import { ChoiceChips } from "@/components/app/choice-chips";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { CASE_STEPS } from "./content";

const CURRENT = 2; // "Present illness"
const SYMPTOMS = [
  { value: "fever", label: "Fever" },
  { value: "chills", label: "Chills" },
  { value: "body-ache", label: "Body ache" },
  { value: "headache", label: "Headache" },
  { value: "cough", label: "Cough" },
  { value: "rash", label: "Rash" },
];
const SELECTED = ["fever", "chills", "body-ache", "headache"];
const ignore = () => {};

function MockWindow() {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
      <div className="flex items-center gap-3 border-b border-line bg-subtle px-4 py-3">
        <span className="flex gap-1.5">
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="size-2.5 rounded-full bg-line-strong" />
          ))}
        </span>
        <span className="mx-auto truncate rounded-pill border border-line bg-card px-4 py-1 font-mono text-[11px] text-ink-muted">
          caseflow / visits / PCT-2026-0042
        </span>
        <span className="hidden w-12 sm:block" />
      </div>

      <div className="grid md:grid-cols-[220px_1fr]">
        <ol className="hidden space-y-0.5 border-r border-line p-3 md:block">
          {CASE_STEPS.map((step, i) => (
            <li
              key={step}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]",
                i === CURRENT ? "bg-accent-soft font-medium text-accent-text" : "text-ink-muted",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border font-mono text-[10px]",
                  i < CURRENT
                    ? "border-transparent bg-success text-success-foreground"
                    : "border-line-strong",
                )}
              >
                {i < CURRENT ? <CheckIcon className="size-3" /> : i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="space-y-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar size="lg">
              <AvatarFallback>AR</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-2xl text-ink-heading">Asha Rao</span>
                <Badge variant="urgent">
                  <AlertTriangleIcon /> Penicillin allergy
                </Badge>
              </div>
              <span className="font-mono text-xs text-ink-muted">
                PCT-2026-0042 · 34 y · Female · follow-up
              </span>
            </div>
            <Badge variant="secondary">Demo data</Badge>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-ink-heading">{CASE_STEPS[CURRENT]}</span>
              <span className="font-mono text-ink-muted">
                Step {CURRENT + 1} of {CASE_STEPS.length}
              </span>
            </div>
            <Progress value={((CURRENT + 1) / CASE_STEPS.length) * 100} />
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium text-ink-heading">Symptoms</span>
            <ChoiceChips
              label="Symptoms"
              options={SYMPTOMS}
              value={SELECTED}
              onChange={ignore}
              showCount={false}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Onset", "3 days ago"],
              ["Course", "Worse in evenings"],
              ["Severity", "Moderate"],
            ].map(([label, value]) => (
              <label key={label} className="space-y-1.5 text-sm font-medium text-ink-heading">
                <span className="block">{label}</span>
                <Input readOnly defaultValue={value} tabIndex={-1} />
              </label>
            ))}
          </div>

          <label className="block space-y-1.5 text-sm font-medium text-ink-heading">
            <span className="block">History of present illness</span>
            <Textarea
              readOnly
              tabIndex={-1}
              rows={3}
              defaultValue="High-grade fever with chills for 3 days, worse in the evenings. Body ache and frontal headache. No rash, cough or bleeding."
            />
          </label>

          <div className="flex justify-between gap-3 border-t border-line pt-5">
            <Button variant="outline" tabIndex={-1}>
              Back
            </Button>
            <Button tabIndex={-1}>
              Save and continue <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductPreview() {
  const target = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target, offset: ["start end", "start 0.2"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [16, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.92, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [40, 0]);

  return (
    // The target ref stays attached in both branches (motion needs it to mount).
    <div ref={target} className="mt-14 [perspective:1600px]">
      <motion.div
        style={reduced ? undefined : { rotateX, scale, y }}
        className="origin-top will-change-transform"
        role="img"
        aria-label="Preview of the case wizard: step 3 of 12, present illness, for a demo patient with a penicillin allergy."
      >
        <div inert>
          <MockWindow />
        </div>
      </motion.div>
    </div>
  );
}
