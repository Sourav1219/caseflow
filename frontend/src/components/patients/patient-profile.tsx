"use client";

/** Profile: header, the always-visible allergy banner, and the tabs. */
import { useQuery } from "@tanstack/react-query";
import { FolderIcon, LockIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { PageSkeleton } from "@/components/shell/shell-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StartCaseButton } from "@/components/visits/start-case-button";
import { usePatientVisits } from "@/components/visits/use-visit";
import { VisitTimeline } from "@/components/visits/visit-timeline";
import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import { GENDERS, labelOf } from "@/lib/patients/format";
import { ALLERGIES, HISTORY, type HistoryItem } from "@/lib/patients/history-config";
import type { Allergy, Patient } from "@/lib/patients/types";

import { AllergyBanner } from "./allergy-banner";
import { HistoryCard } from "./history-card";
import { OverviewTab } from "./overview-tab";
import { PatientAvatar } from "./patient-avatar";
import { ResetPortalPassword } from "./reset-password";
import { SocialHistoryCard } from "./social-history-card";
import { PatientLoadError, usePatient } from "./use-patient";

function ComingLater({ icon: Icon, title, text }: { icon: typeof FolderIcon; title: string; text: string }) {
  return (
    <Empty className="rounded-lg border border-line bg-card py-14">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

const TABS = ["overview", "history", "visits", "documents"];

function Profile({ patient }: { patient: Patient }) {
  const access = usePatientAccess();
  // The open tab lives in the URL, so coming back from a record or a comparison returns to it.
  const requested = useSearchParams().get("tab");
  const tab = requested && TABS.includes(requested) ? requested : "overview";
  const visits = usePatientVisits(patient.id, access.canStartCase);
  const seenBefore = Boolean(visits.data?.length);
  // The same cache entry as the Allergies card, so edits show in the banner at once.
  const allergies = useQuery({
    queryKey: ["patient", patient.id, ALLERGIES.path],
    queryFn: () => api.get<HistoryItem[]>(`/api/patients/${patient.id}/allergies/`),
    initialData: (patient.allergies ?? []) as unknown as HistoryItem[],
    staleTime: 30_000,
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 sm:gap-6">
          <PatientAvatar name={patient.full_name} photoUrl={patient.photo_url} className="size-20 text-xl" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-3xl break-words">{patient.full_name}</h2>
            <p className="font-mono text-sm text-ink-muted">{patient.patient_id}</p>
            <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-ink-body">
              <span>
                {patient.age} years · {labelOf(GENDERS, patient.gender)}
              </span>
              <span>
                Blood group{" "}
                {patient.blood_group && patient.blood_group !== "UNKNOWN" ? patient.blood_group : "unknown"}
              </span>
              <a href={`tel:${patient.phone}`} className="font-mono">
                {patient.phone}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {access.canResetPortalPassword ? <ResetPortalPassword patient={patient} /> : null}
            {access.canStartCase && seenBefore ? <StartCaseButton patientId={patient.id} followUp /> : null}
            {access.canStartCase ? (
              <StartCaseButton patientId={patient.id} variant={seenBefore ? "outline" : "default"} />
            ) : null}
            {access.canRegister ? (
              <Button asChild size="sm" variant={access.canStartCase ? "outline" : "default"}>
                <Link href={access.edit(patient.id)}>
                  <PencilIcon /> Edit
                </Link>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <AllergyBanner allergies={allergies.data as unknown as Allergy[]} />

      <Tabs
        value={tab}
        onValueChange={(next) => window.history.replaceState(null, "", `?tab=${next}`)}
        className="gap-4"
      >
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="history">Medical history</TabsTrigger>
            <TabsTrigger value="visits">Visits</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="overview">
          <OverviewTab patient={patient} />
        </TabsContent>
        <TabsContent value="history">
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <HistoryCard
              patientId={patient.id}
              resource={ALLERGIES}
              canEdit={access.canEditHistory}
              initialData={allergies.data}
            />
            {access.canSeeHistory ? (
              <>
                {HISTORY.map((resource) => (
                  <HistoryCard
                    key={resource.path}
                    patientId={patient.id}
                    resource={resource}
                    canEdit={access.canEditHistory}
                  />
                ))}
                <SocialHistoryCard patientId={patient.id} canEdit={access.canEditHistory} />
              </>
            ) : (
              <p className="flex items-start gap-2 rounded-lg border border-line bg-card p-5 text-sm text-ink-muted">
                <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                Past conditions, surgeries, family history, medications, immunizations and social history are
                visible to doctors only.
              </p>
            )}
          </div>
        </TabsContent>
        <TabsContent value="visits">
          {access.canSeeVisits ? (
            <VisitTimeline patientId={patient.id} />
          ) : (
            <p className="flex items-start gap-2 rounded-lg border border-line bg-card p-5 text-sm text-ink-muted">
              <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              Visits and their clinical notes are visible to doctors only.
            </p>
          )}
        </TabsContent>
        <TabsContent value="documents">
          <ComingLater
            icon={FolderIcon}
            title="Documents"
            text="Uploading and viewing reports arrives in a later phase."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function PatientProfile({ id }: { id: number }) {
  const query = usePatient(id);
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <PatientLoadError error={query.error} />;
  return <Profile key={query.data.id} patient={query.data} />;
}
