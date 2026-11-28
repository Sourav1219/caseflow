import { CheckIcon } from "lucide-react";

import { MouseFollowCard } from "@/components/fx/mouse-follow-card";

import { PORTALS } from "./content";

export function PortalGrid() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {PORTALS.map((portal) => (
        <li key={portal.role}>
          <MouseFollowCard className="h-full p-6">
            <span className="grid size-11 place-items-center rounded-md bg-accent-soft text-accent-text">
              <portal.icon aria-hidden className="size-5" />
            </span>
            <h3 className="mt-5 font-display text-2xl">{portal.role}</h3>
            <p className="mt-1 text-sm text-ink-muted">{portal.tagline}</p>
            <ul className="mt-5 space-y-2.5 border-t border-line-soft pt-5 text-sm text-ink-body">
              {portal.can.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
                  {item}
                </li>
              ))}
            </ul>
          </MouseFollowCard>
        </li>
      ))}
    </ul>
  );
}
