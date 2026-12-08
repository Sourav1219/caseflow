"use client";

/** Portal home: greeting with real counts, the next appointment with a countdown, the last visit,
 * and three quick actions. Mobile first. */
import { CalendarPlusIcon, ClipboardListIcon, PillIcon, UploadIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CLINIC_TIME_ZONE, addressAs, greetingFor } from "@/components/app/dashboard-home";
import { useAuth } from "@/components/auth/auth-provider";
import { OliveArt } from "@/components/dashboard/banner-art";
import { BANNER_ART_CLASS, TodayBanner } from "@/components/dashboard/today-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { dayLabel, hhmm } from "@/lib/appointments/booking";
import { clinicToday, formatDate } from "@/lib/patients/format";

import { MouseFollowCard } from "@/components/fx/mouse-follow-card";

import { DownloadPrescription } from "./download-prescription";
import {
  isUpcoming,
  PATIENT_STATUS,
  startsAt,
  usePortalAppointments,
  usePortalDocuments,
  usePortalPrescriptions,
  usePortalVisits,
} from "./use-portal";

function countdown(to: Date, now: Date): string {
  const minutes = Math.round((to.getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return "now";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `in ${days} ${days === 1 ? "day" : "days"}${hours ? `, ${hours} h` : ""}`;
  return hours ? `in ${hours} h ${minutes % 60} min` : `in ${minutes} min`;
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <MouseFollowCard as="section" className="flex flex-col p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl text-ink-heading">{title}</h2>
        {action}
      </div>
      {children}
    </MouseFollowCard>
  );
}

export function PortalHome() {
  const { user } = useAuth();
  const now = useNow(30_000);
  const appointments = usePortalAppointments();
  const visits = usePortalVisits();
  const prescriptions = usePortalPrescriptions();
  const documents = usePortalDocuments();
  const today = clinicToday();
  const next = (appointments.data ?? [])
    .filter((a) => isUpcoming(a, today))
    .sort((a, b) => startsAt(a).getTime() - startsAt(b).getTime())[0];
  const last = visits.data?.[0];
  const latest = prescriptions.data?.[0];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <TodayBanner
        eyebrow={
          <>
            {now ? (
              <span>
                {new Intl.DateTimeFormat("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: CLINIC_TIME_ZONE,
                }).format(now)}
              </span>
            ) : null}
            {now ? <span aria-hidden>·</span> : null}
            <span className="font-mono tracking-normal">{user.patient_id ?? "Patient"}</span>
          </>
        }
        greeting={`${now ? greetingFor(now) : "Hello"}, ${addressAs(user)}`}
        context="Your visits, prescriptions and reports from the clinic."
        figures={[
          { label: "Visits", value: visits.data?.length ?? null },
          // The soft hyphen lets the word break as "Prescrip-tions" in the narrow phone column.
          { label: "Prescrip\u00ADtions", value: prescriptions.data?.length ?? null },
          { label: "Documents", value: documents.data?.length ?? null },
        ]}
        action={{ label: "Book appointment", href: "/portal/book", icon: <CalendarPlusIcon /> }}
        secondary={{ label: "My visits", href: "/portal/visits", icon: <ClipboardListIcon /> }}
        art={<OliveArt className={BANNER_ART_CLASS} />}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Next appointment"
          action={
            <Link
              href="/portal/appointments"
              className="text-sm text-ochre underline-offset-4 hover:underline"
            >
              All
            </Link>
          }
        >
          {appointments.isPending ? (
            <Skeleton className="h-24" />
          ) : next ? (
            <div className="space-y-2">
              <p className="font-display text-3xl text-ink-heading">
                {now ? countdown(startsAt(next), now) : dayLabel(next.date)}
              </p>
              <p className="text-ink-body">
                {dayLabel(next.date, "EEEE d MMMM")} at{" "}
                <span className="font-mono">{hhmm(next.start_time)}</span> with {next.doctor_name}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={next.status === "REQUESTED" ? "warning" : "success"}>
                  {PATIENT_STATUS[next.status]}
                </Badge>
                {next.token_number ? <Badge variant="secondary">Token {next.token_number}</Badge> : null}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-ink-muted">You have no upcoming appointment.</p>
              <Button asChild size="sm" variant="outline">
                <Link href="/portal/book">
                  <CalendarPlusIcon /> Book one
                </Link>
              </Button>
            </div>
          )}
        </Panel>

        <Panel
          title="Last visit"
          action={
            <Link href="/portal/visits" className="text-sm text-ochre underline-offset-4 hover:underline">
              All visits
            </Link>
          }
        >
          {visits.isPending ? (
            <Skeleton className="h-24" />
          ) : last ? (
            // The date and doctor sit above the list: a <dl> holds only terms and descriptions (audit Q02).
            <div className="space-y-1.5 text-sm">
              <p className="font-medium text-ink-heading">
                {formatDate(last.date)} · {last.doctor_name}
              </p>
              <dl className="space-y-1.5">
                {last.diagnoses.length ? (
                  <div className="flex gap-2">
                    <dt className="text-ink-muted">Diagnosis</dt>
                    <dd className="text-ink-body">{last.diagnoses.map((d) => d.description).join(", ")}</dd>
                  </div>
                ) : null}
                {last.advice ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-ink-muted">Advice</dt>
                    <dd className="line-clamp-2 text-ink-body">{last.advice}</dd>
                  </div>
                ) : null}
                {last.follow_up_date ? (
                  <div className="flex gap-2">
                    <dt className="text-ink-muted">Follow-up</dt>
                    <dd className="text-ink-body">{formatDate(last.follow_up_date)}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Your visits will appear here after your first consultation.
            </p>
          )}
        </Panel>
      </div>

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-3">
        <Button asChild variant="outline" className="h-14 justify-start rounded-lg">
          <Link href="/portal/book">
            <CalendarPlusIcon /> Book appointment
          </Link>
        </Button>
        {latest ? (
          <DownloadPrescription
            url={latest.pdf_url}
            date={latest.date}
            label="Latest prescription"
            className="h-14 justify-start rounded-lg"
          />
        ) : (
          <Button variant="outline" disabled className="h-14 justify-start rounded-lg">
            <PillIcon /> No prescription yet
          </Button>
        )}
        <Button asChild variant="outline" className="h-14 justify-start rounded-lg">
          <Link href="/portal/documents">
            <UploadIcon /> Upload report
          </Link>
        </Button>
      </section>
    </div>
  );
}
