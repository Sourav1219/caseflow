import { ArrowDownIcon } from "lucide-react";
import Link from "next/link";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { LightLines } from "@/components/fx/light-lines";
import { TextRoll } from "@/components/fx/text-roll";
import { WordStagger } from "@/components/fx/word-stagger";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { AnchorLink } from "./anchor-link";
import { HeroVisual } from "./hero-visual";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden pt-28 pb-16 sm:pt-32 md:pt-40 md:pb-28"
    >
      <LightLines className="-z-10" />
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 md:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        <div>
          <Badge className="animate-word-in">General-medicine case taking</Badge>
          <WordStagger
            id="hero-title"
            text="Every patient's story, captured beautifully."
            italic={["beautifully."]}
            delay={0.1}
            className="mt-5 font-display text-[2.75rem] leading-[1.02] tracking-tight text-balance sm:text-6xl lg:text-7xl"
          />
          <p
            className="mt-6 max-w-xl animate-word-in text-lg text-pretty text-ink-body"
            style={{ animationDelay: "0.55s" }}
          >
            CaseFlow walks a doctor through a structured 12-step history, keeps every visit on one timeline
            and turns the consultation into a clean PDF prescription.
          </p>
          <div className="mt-8 flex animate-word-in flex-wrap gap-3" style={{ animationDelay: "0.7s" }}>
            <Button asChild size="lg">
              <Link href="/login">
                <TextRoll>Log in</TextRoll>
                <ArrowIcon />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <AnchorLink section="how-it-works">
                See how it works <ArrowDownIcon data-icon="inline-end" />
              </AnchorLink>
            </Button>
          </div>
        </div>
        <HeroVisual className="mx-auto max-w-80 md:max-w-[520px]" />
      </div>
    </section>
  );
}
