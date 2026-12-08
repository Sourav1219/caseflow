"use client";

/** The patient's details. Contact details and the emergency contact can be changed here; the clinic
 * keeps the rest. Also the way to change the password. */
import { useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PatientAvatar } from "@/components/patients/patient-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, isApiError, type FieldErrors } from "@/lib/api";
import { formatDate, GENDERS, labelOf, SEVERITIES } from "@/lib/patients/format";
import { ADDRESS_MAX, isPersonName, MOBILE_MESSAGE, nameMessage, normalizeMobile } from "@/lib/validation";

import { PortalPage } from "./portal-page";
import { usePortalProfile, type PortalProfile as Profile } from "./use-portal";

const EDITABLE = [
  { name: "phone", label: "Mobile", type: "tel" },
  { name: "email", label: "Email", type: "email" },
  { name: "address", label: "Address", type: "textarea" },
  { name: "city", label: "City", type: "text" },
  { name: "emergency_contact_name", label: "Emergency contact", type: "text" },
  { name: "emergency_contact_phone", label: "Emergency contact's mobile", type: "tel" },
] as const;

type Editable = (typeof EDITABLE)[number]["name"];

export function PortalProfile() {
  const profile = usePortalProfile();
  return (
    <PortalPage title="Profile">
      {profile.isPending ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : profile.isError ? (
        <p className="text-sm text-status-urgent-text">{profile.error.detail}</p>
      ) : (
        <ProfileBody key={profile.dataUpdatedAt} profile={profile.data} />
      )}
    </PortalPage>
  );
}

function ProfileBody({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<Editable, string>>(
    () =>
      Object.fromEntries(EDITABLE.map((f) => [f.name, profile[f.name] ?? ""])) as Record<Editable, string>,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const changed = EDITABLE.some((f) => values[f.name] !== (profile[f.name] ?? ""));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    // The same checks Django makes (lib/validation.ts), so mistakes show before sending.
    const problems: FieldErrors = {};
    if (!normalizeMobile(values.phone)) problems.phone = [MOBILE_MESSAGE];
    if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
      problems.email = ["Enter a valid email address."];
    if (values.city.trim() && !isPersonName(values.city)) problems.city = [nameMessage("city")];
    if (values.address.length > ADDRESS_MAX)
      problems.address = [`Ensure this field has no more than ${ADDRESS_MAX} characters.`];
    if (values.emergency_contact_name.trim() && !isPersonName(values.emergency_contact_name))
      problems.emergency_contact_name = [nameMessage("contact's name")];
    if (values.emergency_contact_phone.trim() && !normalizeMobile(values.emergency_contact_phone))
      problems.emergency_contact_phone = [MOBILE_MESSAGE];
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const saved = await api.patch<Profile>("/api/portal/me/", values);
      queryClient.setQueryData(["portal", "me"], saved);
      toast.success("Your details are saved.");
    } catch (failure) {
      // Field problems show under their field; only anything else needs a toast.
      if (isApiError(failure) && Object.keys(failure.errors).length) setErrors(failure.errors);
      else toast.error(isApiError(failure) ? failure.detail : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="space-y-4 rounded-lg border border-line bg-card p-5 shadow-highlight">
        <div className="flex items-center gap-4">
          <PatientAvatar name={profile.full_name} photoUrl={profile.photo_url} className="size-16 text-lg" />
          <div>
            <h2 className="font-display text-2xl text-ink-heading">{profile.full_name}</h2>
            <p className="font-mono text-sm text-ink-muted">{profile.patient_id}</p>
          </div>
        </div>
        <dl className="divide-y divide-line-soft text-sm">
          {[
            ["Date of birth", `${formatDate(profile.date_of_birth)} (${profile.age} years)`],
            ["Gender", labelOf(GENDERS, profile.gender)],
            [
              "Blood group",
              profile.blood_group && profile.blood_group !== "UNKNOWN" ? profile.blood_group : "Not known",
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-right text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="mb-1.5 text-sm text-ink-muted">Allergies</p>
          {profile.allergies.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {profile.allergies.map((a) => (
                <li key={a.substance}>
                  <Badge variant="urgent">
                    {a.substance} · {labelOf(SEVERITIES, a.severity).toLowerCase()}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-body">None recorded</p>
          )}
        </div>
        <p className="text-xs text-ink-muted">Something here wrong? Tell the clinic at your next visit.</p>
        <Button asChild variant="outline">
          <Link href="/change-password">
            <KeyRoundIcon /> Change password
          </Link>
        </Button>
      </section>

      <form onSubmit={save} className="space-y-4 rounded-lg border border-line bg-card p-5 shadow-highlight">
        <h2 className="font-display text-xl text-ink-heading">Contact details</h2>
        {EDITABLE.map((field) => {
          const id = `profile-${field.name}`;
          const error = errors[field.name]?.[0];
          return (
            <div key={field.name} className="space-y-1.5">
              <Label htmlFor={id}>{field.label}</Label>
              {field.type === "textarea" ? (
                <Textarea
                  id={id}
                  rows={2}
                  maxLength={ADDRESS_MAX}
                  value={values[field.name]}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  aria-invalid={Boolean(error) || undefined}
                />
              ) : (
                <Input
                  id={id}
                  type={field.type}
                  inputMode={field.type === "tel" ? "tel" : undefined}
                  value={values[field.name]}
                  onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  aria-invalid={Boolean(error) || undefined}
                />
              )}
              {error ? <p className="text-xs text-status-urgent-text">{error}</p> : null}
            </div>
          );
        })}
        <Button type="submit" loading={busy} disabled={!changed}>
          Save changes
        </Button>
      </form>
    </div>
  );
}
