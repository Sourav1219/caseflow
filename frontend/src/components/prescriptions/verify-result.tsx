"use client";

/** What the QR code on a prescription shows anyone: whether it is genuine, nothing medical. */
import { useQuery } from "@tanstack/react-query";
import { BadgeCheckIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { api, type ApiError } from "@/lib/api";
import { formatDate } from "@/lib/patients/format";
import type { Verification } from "@/lib/prescriptions/rx";

export function VerifyResult({ token }: { token: string }) {
  const result = useQuery<Verification, ApiError>({
    queryKey: ["verify", token],
    queryFn: () =>
      api.get<Verification>(`/api/verify/${encodeURIComponent(token)}/`, { skipAuthRefresh: true }),
    retry: 1,
  });

  if (result.isPending) return <Skeleton className="h-64 w-full rounded-lg" />;
  if (result.isError)
    return (
      <Card icon={<TriangleAlertIcon className="size-10 text-status-waiting-text" />} title="Couldn't check">
        <p className="text-sm text-ink-muted">Try again in a moment.</p>
      </Card>
    );
  const data = result.data;
  if (!data.valid)
    return (
      <Card icon={<CircleXIcon className="size-10 text-status-urgent-text" />} title="Not verified">
        <p className="text-sm text-ink-body">
          This code doesn&apos;t match any prescription we issued. Check with the clinic before relying on it.
        </p>
      </Card>
    );
  return (
    <Card icon={<BadgeCheckIcon className="size-10 text-status-active-text" />} title="Genuine prescription">
      <dl className="w-full divide-y divide-line-soft text-sm">
        {[
          ["Clinic", data.clinic],
          ["Date", formatDate(data.date)],
          ["Patient", data.patient_initials],
          ["Doctor", data.doctor_name],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right font-medium text-ink-heading">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-ink-muted">No medical details are shown here.</p>
    </Card>
  );
}

function Card({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex w-full flex-col items-center gap-4 rounded-lg border border-line bg-card p-8 text-center shadow-highlight"
    >
      <span aria-hidden>{icon}</span>
      <h1 className="font-display text-3xl text-ink-heading">{title}</h1>
      {children}
    </div>
  );
}
