"use client";

/**
 * The printed slip handed to a patient. It is rendered straight into <body> and only exists on
 * paper: print styles in globals.css hide everything else. Always in the light theme.
 */
import { useQuery } from "@tanstack/react-query";
import { createPortal } from "react-dom";

import { useMounted } from "@/hooks/use-mounted";
import { api } from "@/lib/api";
import type { ClinicSettings, PortalLogin } from "@/lib/patients/types";

export interface SlipData extends PortalLogin {
  patientName: string;
  patientId: string;
}

export function WelcomeSlip({ data }: { data: SlipData }) {
  const mounted = useMounted();
  const clinic = useQuery({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get<ClinicSettings>("/api/clinic-settings/"),
  });
  if (!mounted) return null;

  const rows: [string, string, boolean][] = [
    ["Patient", data.patientName, false],
    ["Patient ID", data.patientId, true],
    ["Portal address", `${window.location.origin}/login`, true],
    ["Username", data.username, true],
    ["Temporary password", data.temp_password, true],
  ];

  return createPortal(
    <div className="print-slip light bg-card text-ink-body">
      <div className="mx-auto max-w-md rounded-lg border border-line-strong p-8">
        <p className="font-display text-3xl">{clinic.data?.name ?? "CaseFlow Clinic"}</p>
        {clinic.data?.address ? <p className="text-sm whitespace-pre-line">{clinic.data.address}</p> : null}
        {clinic.data?.phone ? <p className="text-sm">{clinic.data.phone}</p> : null}
        <p className="mt-6 text-sm">Welcome. Keep this slip: it holds your patient portal login.</p>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          {rows.map(([label, value, mono]) => (
            <div key={label} className="flex justify-between gap-4 py-2 text-sm">
              <dt>{label}</dt>
              <dd className={mono ? "font-mono font-medium break-all text-ink-heading" : "text-ink-heading"}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs">
          You will be asked to choose your own password the first time you log in. Don&apos;t share this slip.
        </p>
      </div>
    </div>,
    document.body,
  );
}
