"use client";

/** Registration: the form, then the one-time success screen with the portal login. */
import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";

import { api } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import type { PatientCreated } from "@/lib/patients/types";

import { PatientForm } from "./patient-form";
import { RegistrationSuccess } from "./registration-success";

export function NewPatient() {
  const access = usePatientAccess();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<PatientCreated | null>(null);
  const [round, setRound] = useState(0);

  // Next.js keeps visited pages alive in the background. Forget the temporary password (and the
  // filled form) as soon as this page is left.
  useLayoutEffect(
    () => () => {
      setCreated(null);
      setRound((value) => value + 1);
    },
    [],
  );

  if (created) {
    return (
      <RegistrationSuccess
        patient={created}
        onAnother={() => {
          setCreated(null);
          setRound((value) => value + 1);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <PatientForm
      key={round}
      submitLabel="Register patient"
      cancelHref={access.list}
      onSubmit={async (body) => {
        const patient = await api.post<PatientCreated>("/api/patients/", body);
        void queryClient.invalidateQueries({ queryKey: ["patients"] });
        setCreated(patient);
      }}
    />
  );
}
