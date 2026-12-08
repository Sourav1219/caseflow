/** "This might already be registered": matching records, each linking to its profile. */
import { UsersIcon } from "lucide-react";
import Link from "next/link";

import { usePatientAccess } from "@/lib/patients/access";
import { formatDate, GENDERS, labelOf } from "@/lib/patients/format";
import type { DuplicateMatch } from "@/lib/patients/types";

const REASON: Record<string, string> = { phone: "same phone", name: "similar name", dob: "same birth date" };

/** `others`: matching records the user may not open (another doctor's patients), counted only. */
export function DuplicateWarning({ matches, others = 0 }: { matches: DuplicateMatch[]; others?: number }) {
  const access = usePatientAccess();
  return (
    <div role="status">
      {matches.length || others ? (
        <div className="rounded-md border border-line bg-warning px-4 py-3 text-warning-foreground">
          <p className="flex items-center gap-2 text-sm font-medium">
            <UsersIcon aria-hidden className="size-4" />
            Possible duplicate: check before registering
          </p>
          {matches.length ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {matches.map((match) => (
                <li key={match.id}>
                  {/* New tab, so what has been typed here is not lost. */}
                  <Link
                    href={access.profile(match.id)}
                    target="_blank"
                    className="font-medium text-warning-foreground underline underline-offset-4"
                  >
                    {match.full_name} · <span className="font-mono text-xs">{match.patient_id}</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </Link>
                  <span className="block text-xs">
                    {match.age} · {labelOf(GENDERS, match.gender)} · born {formatDate(match.date_of_birth)} ·{" "}
                    {match.reasons.map((reason) => REASON[reason]).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {others ? (
            <p className="mt-2 text-sm">
              {matches.length ? "Also matches " : "Matches "}
              {others === 1 ? "a record" : `${others} records`} already at the clinic that you can&apos;t
              open. Check with the front desk before registering.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
