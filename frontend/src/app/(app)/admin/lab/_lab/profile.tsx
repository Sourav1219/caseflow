"use client";

/**
 * Three directions for the profile page, on your own account (Save really saves).
 * A "Staff badge" (chosen): your details on an ID badge, signing in beside it.
 * B "In your words": the profile as sentences with blanks you fill in.
 * C "Your keys": details as tiles, then what your account can and can't open.
 */
import { CheckIcon, LockIcon } from "lucide-react";
import { useState } from "react";

import { CardLine } from "@/components/admin/clinic-card";
import { useAuth } from "@/components/auth/auth-provider";
import { ProfileSaveBar } from "@/components/profile/profile-save-bar";
import { memberSince, SignInPanel } from "@/components/profile/sign-in-panel";
import { StaffBadge } from "@/components/profile/staff-badge";
import { useProfileDraft, type ProfileField, type ProfileForm } from "@/components/profile/use-profile-draft";
import { initials } from "@/components/shell/user-menu";
import { ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

const FIELDS: { field: ProfileField; label: string; type?: "email" | "tel"; doctor?: boolean }[] = [
  { field: "first_name", label: "First name" },
  { field: "last_name", label: "Last name" },
  { field: "email", label: "Email", type: "email" },
  { field: "phone", label: "Phone", type: "tel" },
  { field: "qualification", label: "Qualification", doctor: true },
  { field: "specialization", label: "Specialization", doctor: true },
];

function useFields() {
  const { user } = useAuth();
  return FIELDS.filter((item) => !item.doctor || user.doctor_profile);
}

const fullName = (form: ProfileForm, fallback: string) =>
  `${form.draft.first_name} ${form.draft.last_name}`.trim() || fallback;

/* ---------- A: staff badge (chosen, now the real /profile) ---------- */

function OptionBadge({ form }: { form: ProfileForm }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[25rem_minmax(0,28rem)] lg:justify-center">
      <StaffBadge form={form} />
      <div className="lg:pt-8">
        <SignInPanel />
      </div>
    </div>
  );
}

/* ---------- B: in your words ---------- */

function Blank({ form, field, label }: { form: ProfileForm; field: ProfileField; label: string }) {
  const value = form.draft[field];
  return (
    <input
      aria-label={label}
      aria-invalid={Boolean(form.errors[field])}
      value={value}
      placeholder={label.toLowerCase()}
      size={Math.max(value.length || label.length, 4)}
      onChange={(event) => form.set(field, event.target.value)}
      className={cn(
        "[field-sizing:content] max-w-full min-w-16 border-b-2 border-line-strong bg-transparent px-1 text-center leading-snug text-ink-heading transition-colors outline-none placeholder:text-ink-muted focus:border-sage focus:bg-subtle",
        form.errors[field] && "border-status-urgent-text",
      )}
    />
  );
}

function OptionWords({ form }: { form: ProfileForm }) {
  const { user, role } = useAuth();
  const job: Record<Role, string> = {
    ADMIN: "I run the clinic as its admin.",
    DOCTOR: "I see patients here as a doctor.",
    RECEPTIONIST: "I look after the front desk.",
    PATIENT: "",
  };
  const problems = Object.values(form.errors).filter(Boolean);
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-3 font-display text-2xl leading-[2.1] text-ink-muted sm:text-3xl sm:leading-[2.1]">
        <p>
          My name is <Blank form={form} field="first_name" label="First name" />{" "}
          <Blank form={form} field="last_name" label="Last name" />. {job[role]}
        </p>
        <p>
          Write to me at <Blank form={form} field="email" label="Email" />, or call{" "}
          <Blank form={form} field="phone" label="Phone" />.
        </p>
        {user.doctor_profile ? (
          <p>
            I hold <Blank form={form} field="qualification" label="Qualification" /> and my field is{" "}
            <Blank form={form} field="specialization" label="Specialization" />.
          </p>
        ) : null}
      </div>
      {problems.length ? (
        <ul className="text-sm text-status-urgent-text">
          {problems.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm text-ink-muted">
        With CaseFlow since {memberSince(user.date_joined)}. Type in any blank to change it.
      </p>
      <div className="border-t border-line pt-6">
        <SignInPanel />
      </div>
    </div>
  );
}

/* ---------- C: your keys ---------- */

const KEYS: Record<Role, { open: string[]; locked: string[] }> = {
  ADMIN: {
    open: ["Staff accounts", "Patient details", "Appointments", "Clinic settings", "Analytics", "Audit log"],
    locked: ["Visits and case notes", "Allergies and vitals", "Prescriptions", "Documents"],
  },
  DOCTOR: {
    open: ["Patient records", "Case taking", "Prescriptions", "Documents", "Your queue", "Your analytics"],
    locked: ["Staff accounts", "Clinic settings", "Audit log"],
  },
  RECEPTIONIST: {
    open: ["Patient details", "Appointments", "Queue", "Vitals", "Allergy alert", "Documents"],
    locked: ["Case notes", "Prescriptions", "Staff accounts", "Clinic settings", "Audit log"],
  },
  PATIENT: { open: [], locked: [] },
};

function OptionKeys({ form }: { form: ProfileForm }) {
  const { user, role } = useAuth();
  const fields = useFields();
  const name = fullName(form, user.username);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 place-items-center rounded-pill bg-accent-soft font-display text-2xl text-accent-text">
          {initials(name)}
        </span>
        <div>
          <h2 className="font-display text-3xl text-ink-heading">{name}</h2>
          <p className="text-sm text-ink-muted">
            {ROLE_LABEL[role]} · with CaseFlow since {memberSince(user.date_joined)}
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.5fr_1fr]">
        {fields.map(({ field, label, type }) => (
          <div key={field} className="rounded-md border border-line bg-card px-4 py-3 shadow-highlight">
            <p className="text-xs text-ink-muted">{label}</p>
            <CardLine
              label={label}
              type={type}
              value={form.draft[field]}
              error={form.errors[field]}
              onChange={(value) => form.set(field, value)}
              className="text-ink-heading"
            />
          </div>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="rounded-lg border border-line bg-card p-5 shadow-highlight">
          <h2 className="font-display text-xl text-ink-heading">What your account opens</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {KEYS[role].open.map((item, i) => (
              <li
                key={item}
                className="flex animate-cell-in items-center gap-2 rounded-md bg-accent-soft px-3 py-2.5 text-sm text-accent-text"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <CheckIcon aria-hidden className="size-4" /> {item}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 font-sans text-sm text-ink-muted">Closed to you</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {KEYS[role].locked.map((item) => (
              <li
                key={item}
                className="flex items-center gap-1.5 rounded-pill border border-dashed border-line-strong px-3 py-1.5 text-xs text-ink-muted"
              >
                <LockIcon aria-hidden className="size-3.5" /> {item}
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-4">
          <SignInPanel />
        </div>
      </div>
    </div>
  );
}

const OPTIONS = [
  { key: "A", label: "A  Staff badge", Component: OptionBadge },
  { key: "B", label: "B  In your words", Component: OptionWords },
  { key: "C", label: "C  Your keys", Component: OptionKeys },
] as const;

export function ProfileLab() {
  const form = useProfileDraft();
  const [chosen, setChosen] = useState<(typeof OPTIONS)[number]["key"]>("A");
  const { Component } = OPTIONS.find((option) => option.key === chosen) ?? OPTIONS[0];
  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Design option"
          className="inline-flex rounded-pill border border-line bg-card p-1"
        >
          {OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={chosen === option.key}
              onClick={() => setChosen(option.key)}
              className={cn(
                "h-8 rounded-pill px-3.5 text-xs font-medium whitespace-pre text-ink-muted hover:text-ink-heading",
                chosen === option.key && "bg-subtle text-ink-heading shadow-highlight",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">Live data: your own account. Save really saves.</p>
      </div>
      <Component form={form} />
      <ProfileSaveBar form={form} />
    </div>
  );
}
