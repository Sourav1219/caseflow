"use client";

/**
 * Register or edit a patient on one page: sectioned, with a sticky section list, a live check for
 * existing records, and a photo that is shrunk before upload. Allergies can only be entered while
 * registering; afterwards doctors manage them from the profile.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

import { FormAlert } from "@/components/auth/form-alert";
import { SessionExpiredDialog } from "@/components/auth/session-expired-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form } from "@/components/ui/form";
import { useDebounced } from "@/hooks/use-debounced";
import { api, isApiError } from "@/lib/api";
import { usePatientAccess } from "@/lib/patients/access";
import {
  defaultValues,
  patientSchema,
  toFormData,
  type PatientFormOutput,
  type PatientFormValues,
} from "@/lib/patients/form-schema";
import {
  BLOOD_GROUPS,
  clinicToday,
  GENDERS,
  INDIAN_MOBILE,
  labelOf,
  MARITAL_STATUSES,
  normalizePhone,
  SEVERITIES,
} from "@/lib/patients/format";
import type { DuplicateMatch, Patient } from "@/lib/patients/types";

import { DuplicateWarning } from "./duplicate-warning";
import { SelectField, TextField } from "./form-controls";
import { PhotoField } from "./photo-field";
import { SectionNav } from "./section-nav";

const SECTIONS = [
  { id: "identity", title: "Identity" },
  { id: "contact", title: "Contact" },
  { id: "emergency", title: "Emergency contact" },
  { id: "personal", title: "Personal" },
  { id: "allergies", title: "Allergies", medical: true },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardContent className="space-y-4">
        <h3 className="font-display text-xl">{title}</h3>
        {children}
      </CardContent>
    </Card>
  );
}

/** Existing records that look like what is being typed (checked 300 ms after typing stops). */
function useDuplicates(
  values: { first: string; last: string; phone: string; dob: string },
  exclude?: number,
) {
  const digits = normalizePhone(values.phone);
  const name = `${values.first} ${values.last}`.trim();
  const query = useDebounced(
    {
      phone: INDIAN_MOBILE.test(digits) ? digits : "",
      name: name.replace(/\s/g, "").length >= 3 ? name : "",
      dob: /^(19|20)\d\d-\d\d-\d\d$/.test(values.dob) ? values.dob : "",
    },
    300,
  );
  const enabled = Boolean(query.phone || query.name);
  const result = useQuery({
    queryKey: ["patient-duplicates", query, exclude ?? null],
    queryFn: ({ signal }) =>
      api.get<{ matches: DuplicateMatch[]; others?: string[][] }>("/api/patients/check-duplicate/", {
        params: { ...query, exclude },
        signal,
      }),
    enabled,
  });
  // `others`: matches a doctor may not open (not their patients); only their reasons are given.
  return enabled
    ? { matches: result.data?.matches ?? [], others: result.data?.others ?? [] }
    : { matches: [], others: [] };
}

export function PatientForm({
  patient,
  onSubmit,
  submitLabel,
  cancelHref,
}: {
  /** Set when editing. */
  patient?: Patient;
  onSubmit: (body: FormData) => Promise<void>;
  submitLabel: string;
  cancelHref: string;
}) {
  const access = usePatientAccess();
  const isNew = !patient;
  const form = useForm<PatientFormValues, unknown, PatientFormOutput>({
    resolver: zodResolver(patientSchema),
    defaultValues: defaultValues(patient),
  });
  const allergyRows = useFieldArray({ control: form.control, name: "allergies" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [failure, setFailure] = useState<{ message: string | null; attempt: number }>({
    message: null,
    attempt: 0,
  });
  const [photoError, setPhotoError] = useState<string>();

  const [first, last, phone, dob] = useWatch({
    control: form.control,
    name: ["first_name", "last_name", "phone", "date_of_birth"],
  });
  const { matches, others } = useDuplicates({ first, last, phone, dob }, patient?.id);
  const phoneMatches = matches.filter((match) => match.reasons.includes("phone"));
  const nameMatches = matches.filter((match) => !match.reasons.includes("phone"));
  const phoneOthers = others.filter((reasons) => reasons.includes("phone")).length;
  const nameOthers = others.length - phoneOthers;

  const submit = form.handleSubmit(
    async (values) => {
      setFailure((value) => ({ ...value, message: null }));
      setPhotoError(undefined);
      try {
        await onSubmit(toFormData(values, photo, isNew));
      } catch (error) {
        // The session ended: the sign-in dialog below takes over and sends this form again (audit L05).
        if (isApiError(error) && error.status === 401) return;
        let message = "Can't reach the server. Nothing was saved. Try again.";
        if (isApiError(error)) {
          message = error.detail;
          for (const [field, messages] of Object.entries(error.errors)) {
            if (field === "photo") setPhotoError(messages.join(" "));
            else if (field !== "non_field_errors") {
              form.setError(field as keyof PatientFormValues, { message: messages.join(" ") });
            }
          }
        }
        setFailure((value) => ({ message, attempt: value.attempt + 1 }));
      }
    },
    () =>
      setFailure((value) => ({ message: "Please fix the highlighted fields.", attempt: value.attempt + 1 })),
  );

  return (
    <Form {...form}>
      {/* Session ended mid-form: sign in here and the form is sent again, nothing retyped. */}
      <SessionExpiredDialog onRestored={() => void submit()} />
      <form
        onSubmit={submit}
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]"
      >
        <div className="sticky top-16 z-10 min-w-0 bg-paper py-2 lg:top-24 lg:py-0">
          <SectionNav sections={SECTIONS.filter((section) => access.canSeeMedical || !section.medical)} />
        </div>

        <div className="min-w-0 space-y-5">
          <Section id="identity" title="Identity">
            <PhotoField
              name={`${first} ${last}`.trim()}
              currentUrl={patient?.photo_url}
              value={photo}
              onChange={setPhoto}
              error={photoError}
            />
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <TextField name="first_name" label="First name" autoComplete="off" />
              <TextField name="last_name" label="Last name" autoComplete="off" />
              <TextField
                name="date_of_birth"
                label="Date of birth"
                type="date"
                min="1900-01-01"
                max={clinicToday()}
              />
              <SelectField name="gender" label="Gender" options={GENDERS} />
              {access.canSeeMedical ? (
                <SelectField name="blood_group" label="Blood group" options={BLOOD_GROUPS} />
              ) : null}
            </div>
            <DuplicateWarning matches={nameMatches} others={nameOthers} />
          </Section>

          <Section id="contact" title="Contact">
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <TextField
                name="phone"
                label="Mobile number"
                type="tel"
                inputMode="numeric"
                placeholder="9876543210"
              />
              <TextField name="email" label="Email (optional)" type="email" />
              <TextField name="city" label="City" />
              <TextField name="address" label="Address" multiline className="sm:col-span-2" />
            </div>
            <DuplicateWarning matches={phoneMatches} others={phoneOthers} />
          </Section>

          <Section id="emergency" title="Emergency contact">
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <TextField name="emergency_contact_name" label="Name" />
              <TextField
                name="emergency_contact_phone"
                label="Mobile number"
                type="tel"
                inputMode="numeric"
              />
            </div>
          </Section>

          <Section id="personal" title="Personal">
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <SelectField name="marital_status" label="Marital status" options={MARITAL_STATUSES} optional />
              <TextField name="occupation" label="Occupation" />
            </div>
          </Section>

          {access.canSeeMedical ? (
            <Section id="allergies" title="Allergies">
              {isNew ? (
                <>
                  {allergyRows.fields.length === 0 ? (
                    <p className="text-sm text-ink-muted">None added. Add any the patient reports.</p>
                  ) : null}
                  <ul className="space-y-3">
                    {allergyRows.fields.map((row, index) => (
                      <li
                        key={row.id}
                        className="grid items-start gap-3 rounded-md border border-line p-3 sm:grid-cols-[1fr_1fr_9rem_auto]"
                      >
                        <TextField name={`allergies.${index}.substance`} label="Substance" />
                        <TextField name={`allergies.${index}.reaction`} label="Reaction" />
                        <SelectField
                          name={`allergies.${index}.severity`}
                          label="Severity"
                          options={SEVERITIES}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="sm:mt-6"
                          aria-label={`Remove allergy ${index + 1}`}
                          onClick={() => allergyRows.remove(index)}
                        >
                          <Trash2Icon />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => allergyRows.append({ substance: "", reaction: "", severity: "MILD" })}
                  >
                    <PlusIcon /> Add allergy
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-sm">
                    {patient.allergies?.length
                      ? patient.allergies
                          .map((a) => `${a.substance} (${labelOf(SEVERITIES, a.severity)})`)
                          .join(", ")
                      : "No known allergies."}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {access.canEditHistory
                      ? "Change allergies on the profile, under Medical history."
                      : "Only a doctor can change allergies after registration."}
                  </p>
                </>
              )}
            </Section>
          ) : null}

          <FormAlert {...failure} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button asChild variant="ghost">
              <Link href={cancelHref}>Cancel</Link>
            </Button>
            <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving…" : submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
