/** Always visible above the profile tabs: the allergies, or a calm "No known allergies". */
import { AlertTriangleIcon, ShieldCheckIcon } from "lucide-react";

import { labelOf, SEVERITIES } from "@/lib/patients/format";
import type { Allergy } from "@/lib/patients/types";

export function AllergyBanner({
  allergies,
}: {
  allergies: Pick<Allergy, "id" | "substance" | "severity">[];
}) {
  if (allergies.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-md border border-line bg-subtle px-4 py-3 text-sm text-ink-body">
        <ShieldCheckIcon aria-hidden className="size-4 text-ink-muted" />
        No known allergies
      </p>
    );
  }
  return (
    <div
      role="region"
      aria-label="Allergy alert"
      className="flex items-start gap-3 rounded-md border border-alert-foreground/40 bg-alert px-4 py-3 text-alert-foreground"
    >
      <AlertTriangleIcon aria-hidden className="mt-0.5 size-5 shrink-0 animate-alert-pulse" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">Allergies</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {allergies.map((allergy) => (
            <li key={allergy.id}>
              <span className="font-medium">{allergy.substance}</span> ·{" "}
              {labelOf(SEVERITIES, allergy.severity ?? "MILD")}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
