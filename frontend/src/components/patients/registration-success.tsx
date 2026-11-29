"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePatientAccess } from "@/lib/patients/access";
import type { PatientCreated } from "@/lib/patients/types";

import { PortalCredentials } from "./portal-credentials";

export function RegistrationSuccess({
  patient,
  onAnother,
}: {
  patient: PatientCreated;
  onAnother: () => void;
}) {
  const access = usePatientAccess();
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus and the view to the result: the submit button that had focus is gone.
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="space-y-5 text-center">
        <svg aria-hidden viewBox="0 0 64 64" className="mx-auto size-20 animate-pop">
          <circle cx="32" cy="32" r="30" className="fill-success" />
          <path
            d="M18 33l10 10 19-21"
            fill="none"
            pathLength={1}
            strokeDasharray="1"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-check stroke-success-foreground"
          />
        </svg>
        <div>
          <h2
            ref={heading}
            tabIndex={-1}
            className="font-display text-2xl outline-none focus-visible:shadow-none"
          >
            {patient.full_name} is registered
          </h2>
          <p className="mt-2 text-xs text-ink-muted">Patient ID</p>
          <p className="font-mono text-3xl font-medium text-ink-heading select-all sm:text-4xl">
            {patient.patient_id}
          </p>
        </div>
        <PortalCredentials
          data={{
            patientName: patient.full_name,
            patientId: patient.patient_id,
            username: patient.portal_username ?? patient.patient_id,
            temp_password: patient.temp_password,
          }}
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link href={access.profile(patient.id)}>Open profile</Link>
          </Button>
          <Button variant="ghost" onClick={onAnother}>
            Register another
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
