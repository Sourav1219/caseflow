import { Marquee } from "@/components/fx/marquee";

import { TECH } from "./content";

export function TechStrip() {
  return (
    <section aria-labelledby="tech-title" className="border-y border-line py-12 md:py-16">
      <h2
        id="tech-title"
        className="mb-8 text-center font-sans text-xs font-medium tracking-[0.16em] text-ink-muted uppercase"
      >
        Built with
      </h2>
      <Marquee>
        {TECH.map((tech) => (
          <span key={tech.name} className="flex items-baseline gap-3 px-8 md:px-12">
            <span className="font-display text-3xl whitespace-nowrap text-ink-heading md:text-4xl">
              {tech.name}
            </span>
            <span className="font-mono text-xs text-ink-muted">{tech.role}</span>
          </span>
        ))}
      </Marquee>
    </section>
  );
}
