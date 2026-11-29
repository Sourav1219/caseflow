"use client";

/** Sticky list of the form's sections; the one in view is highlighted. */
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export function SectionNav({ sections }: { sections: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(sections[0]?.id);

  useEffect(() => {
    const onScroll = () => {
      // The last section whose top has passed the upper third; at the very bottom, the last one.
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let found = sections[0]?.id;
      for (const { id } of sections) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= window.innerHeight / 3) found = id;
      }
      setCurrent(atEnd ? sections[sections.length - 1]?.id : found);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sections]);

  return (
    <nav aria-label="Form sections">
      <ul className="flex gap-1 overflow-x-auto lg:flex-col">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={current === section.id ? "location" : undefined}
              onClick={() => setCurrent(section.id)}
              className={cn(
                "flex h-9 items-center rounded-pill px-3.5 text-sm whitespace-nowrap no-underline transition-colors",
                current === section.id
                  ? "bg-accent-soft font-medium text-accent-text"
                  : "text-ink-body hover:bg-subtle",
              )}
            >
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
