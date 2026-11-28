import { AnimatedNumber } from "@/components/fx/animated-number";
import { cn } from "@/lib/utils";

import { STATS } from "./content";

/** Product facts that count up when they scroll into view (no usage numbers). */
export function StatsStrip() {
  return (
    <section aria-label="CaseFlow in numbers" className="border-y border-line bg-card">
      <ul className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
        {STATS.map((stat, i) => (
          <li
            key={stat.spoken}
            className={cn(
              "flex flex-col gap-2 border-line px-4 py-8 sm:px-6 md:py-12",
              i % 2 === 1 && "border-l",
              i >= 2 && "border-t md:border-t-0",
              i === 2 && "md:border-l",
            )}
          >
            <span className="sr-only">{stat.spoken}</span>
            <span aria-hidden className="font-display text-5xl leading-none text-ink-heading md:text-6xl">
              <AnimatedNumber value={stat.value} suffix={stat.suffix} />
            </span>
            <span aria-hidden className="text-sm font-medium text-ink-heading">
              {stat.label}
            </span>
            <span className="text-sm text-ink-muted">{stat.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
