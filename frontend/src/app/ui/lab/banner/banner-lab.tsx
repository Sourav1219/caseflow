"use client";

/**
 * Banner art preview for the patient portal's home, in the style of the admin's sage sprig (botanical
 * line drawings: draw once ~2 s, then sway, flutter and pollen; large screens only; still for reduced
 * motion). Doctors have the eucalyptus, reception the lavender and the admin the sage sprig; the drawings
 * live in components/dashboard/banner-art.tsx.
 */
import { useState } from "react";

import { SageSprig } from "@/components/dashboard/sage-sprig";
import { BANNER_ART_CLASS, TodayBanner } from "@/components/dashboard/today-banner";
import { Button } from "@/components/ui/button";
import { ChamomileArt, JasmineArt, OliveArt, TulsiArt } from "@/components/dashboard/banner-art";

/* ---------- The lab ---------- */

const OPTIONS = [
  { key: "now", title: "Now: sage sprig (the portal has it until you choose)", Art: SageSprig },
  { key: "I", title: "I  Tulsi", Art: TulsiArt },
  { key: "J", title: "J  Jasmine", Art: JasmineArt },
  { key: "E", title: "E  Chamomile", Art: ChamomileArt },
  { key: "G", title: "G  Olive branch", Art: OliveArt },
] as const;

export function BannerLab() {
  const [round, setRound] = useState(0);
  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          The patient portal banner with each drawing (large screens only). Sample figures.
        </p>
        <Button variant="outline" size="sm" onClick={() => setRound((n) => n + 1)}>
          Play again
        </Button>
      </div>
      {OPTIONS.map(({ key, title, Art: Drawing }) => (
        <section key={`${key}-${round}`} className="space-y-2">
          <h2 className="font-sans text-sm font-semibold whitespace-pre text-ink-heading">{title}</h2>
          <TodayBanner
            eyebrow={<span>Wednesday 2 December · PCT-2026-0002</span>}
            greeting="Good afternoon, Ikbal"
            context="Your visits, prescriptions and reports from the clinic."
            figures={[
              { label: "Visits", value: 12 },
              { label: "Prescriptions", value: 8 },
              { label: "Documents", value: 3 },
            ]}
            action={{ label: "Book appointment", href: "#" }}
            secondary={{ label: "My visits", href: "#" }}
            art={<Drawing className={BANNER_ART_CLASS} />}
          />
        </section>
      ))}
    </div>
  );
}
