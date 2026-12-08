"use client";

import { useQuery } from "@tanstack/react-query";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { formatDate, GENDERS, labelOf, MARITAL_STATUSES } from "@/lib/patients/format";
import type { Patient, Vitals } from "@/lib/patients/types";

import { VitalsTrends } from "./vitals-trends";

function Facts({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="font-display text-xl">{title}</h3>
        <dl className="divide-y divide-line-soft text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-ink-muted">{label}</dt>
              <dd className="text-right break-words text-ink-heading">
                {value || <span className="text-ink-muted">Not set</span>}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function LastVitals({ patientId }: { patientId: number }) {
  const query = useQuery({
    queryKey: ["patient", patientId, "last-vitals"],
    queryFn: () =>
      api.get<{ recorded_at: string | null; vitals: Vitals | null }>(
        `/api/patients/${patientId}/last-vitals/`,
      ),
  });
  const vitals = query.data?.vitals;
  const readings: [string, string | null | undefined][] = vitals
    ? [
        [
          "Blood pressure",
          vitals.bp_systolic && vitals.bp_diastolic
            ? `${vitals.bp_systolic}/${vitals.bp_diastolic} mmHg`
            : null,
        ],
        ["Pulse", vitals.pulse ? `${vitals.pulse} /min` : null],
        ["Temperature", vitals.temperature_c ? `${vitals.temperature_c} °C` : null],
        ["SpO₂", vitals.spo2 ? `${vitals.spo2} %` : null],
        ["Respiratory rate", vitals.respiratory_rate ? `${vitals.respiratory_rate} /min` : null],
        ["Weight", vitals.weight_kg ? `${vitals.weight_kg} kg` : null],
        ["Height", vitals.height_cm ? `${vitals.height_cm} cm` : null],
        ["BMI", vitals.bmi],
      ]
    : [];

  return (
    <Card className="lg:col-span-2">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-xl">Last vitals</h3>
          {query.data?.recorded_at ? (
            <p className="text-xs text-ink-muted">Recorded {formatDate(query.data.recorded_at)}</p>
          ) : null}
        </div>
        {query.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : query.isError ? (
          <p className="text-sm text-alert-foreground">Couldn&apos;t load vitals.</p>
        ) : !vitals ? (
          <p className="text-sm text-ink-muted">No vitals recorded yet.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {readings
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="rounded-md border border-line bg-subtle px-3 py-2">
                  <dt className="text-xs text-ink-muted">{label}</dt>
                  <dd className="font-mono text-base text-ink-heading">{value}</dd>
                </div>
              ))}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

export function OverviewTab({ patient }: { patient: Patient }) {
  const { canSeeMedical } = usePatientAccess();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Facts
        title="Key facts"
        rows={[
          ["Date of birth", formatDate(patient.date_of_birth)],
          ["Gender", labelOf(GENDERS, patient.gender)],
          ["Marital status", labelOf(MARITAL_STATUSES, patient.marital_status)],
          ["Occupation", patient.occupation ?? ""],
          ["Email", patient.email ?? ""],
          ["Address", [patient.address, patient.city].filter(Boolean).join(", ")],
          [
            "Registered",
            [formatDate(patient.created_at), patient.created_by_name].filter(Boolean).join(" by "),
          ],
          ["Portal username", patient.portal_username ?? ""],
        ]}
      />
      <Facts
        title="Emergency contact"
        rows={[
          ["Name", patient.emergency_contact_name ?? ""],
          ["Mobile", patient.emergency_contact_phone ?? ""],
        ]}
      />
      {canSeeMedical ? (
        <>
          <LastVitals patientId={patient.id} />
          <VitalsTrends patientId={patient.id} />
        </>
      ) : null}
    </div>
  );
}
