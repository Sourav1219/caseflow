"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { AuroraBackground } from "@/components/fx/aurora-background";
import { BlurFade } from "@/components/fx/blur-fade";
import { CountUp } from "@/components/fx/count-up";
import { SpotlightCard } from "@/components/fx/spotlight-card";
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

      <h3 className="pt-2 font-display text-2xl">fx components</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <AuroraBackground className="rounded-xl border bg-card">
          <div className="flex min-h-48 flex-col items-center justify-center gap-2 p-6 text-center">
            <BlurFade>
              <p className="font-display text-4xl">Aurora + BlurFade</p>
            </BlurFade>
            <BlurFade delay={0.15}>
              <p className="text-sm text-muted-foreground">
                Public pages only. Theme colours, no hard-coded values.
              </p>
            </BlurFade>
          </div>
        </AuroraBackground>
        <div className="grid gap-4 sm:grid-cols-2">
          <SpotlightCard className="p-5">
            <p className="text-sm text-muted-foreground">Patients seen</p>
            <CountUp value={12480} className="font-mono text-3xl font-medium" />
            <p className="mt-2 text-xs text-muted-foreground">Hover: SpotlightCard follows the pointer</p>
          </SpotlightCard>
          <SpotlightCard className="p-5">
            <p className="text-sm text-muted-foreground">Avg. consultation</p>
            <CountUp value={11.5} decimals={1} suffix=" min" className="font-mono text-3xl font-medium" />
            <p className="mt-2 text-xs text-muted-foreground">CountUp, en-IN number format</p>
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}
