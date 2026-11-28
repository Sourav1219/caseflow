"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { AnimatedLink } from "@/components/fx/animated-link";
import { AnimatedNumber } from "@/components/fx/animated-number";
import { BlurFade } from "@/components/fx/blur-fade";
import { ScrollRevealText } from "@/components/fx/scroll-reveal-text";
import { StackedCards } from "@/components/fx/stacked-cards";
import { TextRoll } from "@/components/fx/text-roll";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { duration, motionPresets, spring, useReducedMotionSafe, type MotionPresetName } from "@/lib/motion";

const NAMES = Object.keys(motionPresets).filter((n) => n !== "staggerChildren") as MotionPresetName[];

function PresetDemo({ name }: { name: MotionPresetName }) {
  const { variants } = useReducedMotionSafe();
  const [run, setRun] = useState(0);

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <code className="font-mono text-sm">{name}</code>
        <Button size="xs" variant="outline" onClick={() => setRun((n) => n + 1)}>
          Replay
        </Button>
      </div>
      <div className="flex h-24 items-center justify-center overflow-hidden rounded-lg bg-muted">
        <AnimatePresence mode="wait">
          <motion.div
            key={run}
            variants={variants[name]}
            initial="hidden"
            animate="visible"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            CaseFlow
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function StaggerDemo() {
  const { variants } = useReducedMotionSafe();
  const [run, setRun] = useState(0);

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <code className="font-mono text-sm">staggerChildren + fadeUp</code>
        <Button size="xs" variant="outline" onClick={() => setRun((n) => n + 1)}>
          Replay
        </Button>
      </div>
      <motion.ul
        key={run}
        variants={variants.staggerChildren}
        initial="hidden"
        animate="visible"
        className="flex h-24 items-center justify-center gap-2 rounded-lg bg-muted"
      >
        {["Vitals", "Complaints", "Exam", "Diagnosis"].map((label) => (
          <motion.li
            key={label}
            variants={variants.fadeUp}
            className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground"
          >
            {label}
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}

export function MotionDemo() {
  const { reduced } = useReducedMotionSafe();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={reduced ? "default" : "secondary"}>
          prefers-reduced-motion: {reduced ? "ON (opacity only)" : "off"}
        </Badge>
        <span className="text-muted-foreground">
          Tokens: fast {duration.fast}s · base {duration.base}s · slow {duration.slow}s · springs:{" "}
          {Object.keys(spring).join(", ")}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NAMES.map((name) => (
          <PresetDemo key={name} name={name} />
        ))}
        <StaggerDemo />
      </div>

      <h3 className="pt-2 font-display text-2xl">Animated components</h3>
      <p className="text-sm text-ink-muted">
        Adapted from Skiper UI (free tier, attribution required) and NumberFlow. All use theme colours and
        fall back to plain content when reduced motion is on.
      </p>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3 rounded-lg border border-line bg-card p-5 shadow-highlight">
          <p className="text-xs text-ink-muted">TextRoll · hover each item</p>
          <nav className="flex flex-wrap gap-5 text-lg font-medium text-ink-heading">
            {["Product", "For clinics", "Security", "About"].map((label) => (
              <a key={label} href="#motion" className="text-ink-heading no-underline">
                <TextRoll center>{label}</TextRoll>
              </a>
            ))}
          </nav>
        </div>
        <div className="space-y-3 rounded-lg border border-line bg-card p-5 shadow-highlight">
          <p className="text-xs text-ink-muted">AnimatedLink · three underline directions</p>
          <div className="flex flex-wrap gap-5 text-[15px]">
            <AnimatedLink href="#motion">Slide</AnimatedLink>
            <AnimatedLink href="#motion" direction="reverse">
              Reverse
            </AnimatedLink>
            <AnimatedLink href="#motion" direction="center">
              Center
            </AnimatedLink>
            <AnimatedLink href="https://skiper-ui.com" external>
              Skiper UI
            </AnimatedLink>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-card p-5 shadow-highlight">
          <div>
            <p className="text-xs text-ink-muted">Patients seen</p>
            <AnimatedNumber value={12480} className="font-mono text-3xl font-medium text-ink-heading" />
          </div>
          <div>
            <p className="text-xs text-ink-muted">Avg. consultation</p>
            <AnimatedNumber
              value={11.5}
              format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
              suffix=" min"
              className="font-mono text-3xl font-medium text-ink-heading"
            />
          </div>
          <p className="col-span-2 text-xs text-ink-muted">
            AnimatedNumber (NumberFlow): rolls up when it scrolls in.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-mist px-6 py-14 text-center">
        <BlurFade>
          <p className="mb-4 text-xs text-ink-muted">ScrollRevealText · scroll slowly</p>
        </BlurFade>
        <ScrollRevealText
          as="p"
          text="Every patient's story, taken with care."
          className="mx-auto max-w-3xl text-4xl leading-tight md:text-5xl"
        />
      </div>

      <div>
        <p className="mb-2 text-xs text-ink-muted">
          StackedCards · keep scrolling: each step pins and stacks
        </p>
        <StackedCards
          items={[
            {
              id: "register",
              step: "01",
              title: "Register",
              text: "Reception adds the patient; the ID is created instantly.",
            },
            {
              id: "history",
              step: "02",
              title: "Take the history",
              text: "Complaints, illness and review of systems in one guided flow.",
            },
            {
              id: "prescribe",
              step: "03",
              title: "Prescribe",
              text: "Allergies are checked before a drug is added.",
            },
          ].map((s) => ({
            id: s.id,
            content: (
              <div className="flex h-full flex-col justify-end gap-3">
                <span className="font-mono text-sm text-clay-text">{s.step}</span>
                <p className="font-display text-4xl text-ink-heading">{s.title}</p>
                <p className="max-w-md text-ink-body">{s.text}</p>
              </div>
            ),
          }))}
        />
      </div>
    </div>
  );
}
