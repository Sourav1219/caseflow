"use client";

/**
 * StaffBadge: the signed-in staff member's details on a hanging ID badge. Name and role on the pine
 * head; below, each line is edited in place (the draft is saved from ProfileSaveBar). The badge swings
 * into place once, and stays still for reduced motion. Design record: docs/design/README.md
 * ("Profile", option A).
 */
import { motion } from "motion/react";

import { CardLine } from "@/components/admin/clinic-card";
import { useAuth } from "@/components/auth/auth-provider";
import { initials } from "@/components/shell/user-menu";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { usePrefersReducedMotion } from "@/lib/motion";

import { memberSince } from "./sign-in-panel";
import type { ProfileField, ProfileForm } from "./use-profile-draft";

const FIELDS: { field: ProfileField; label: string; type?: "email" | "tel"; doctor?: boolean }[] = [
  { field: "first_name", label: "First name" },
  { field: "last_name", label: "Last name" },
  { field: "email", label: "Email", type: "email" },
  { field: "phone", label: "Phone", type: "tel" },
  { field: "qualification", label: "Qualification", doctor: true },
  { field: "specialization", label: "Specialization", doctor: true },
];

/** Label beside value; stacked on very narrow phones so an email doesn't break mid-word. */
const ROW =
  "grid grid-cols-[6.25rem_minmax(0,1fr)] items-start gap-2 text-sm max-[379px]:grid-cols-1 max-[379px]:gap-0";

export function StaffBadge({ form }: { form: ProfileForm }) {
  const { user, role } = useAuth();
  const reduced = usePrefersReducedMotion();
  const name = `${form.draft.first_name} ${form.draft.last_name}`.trim() || user.username;
  return (
    <div className="mx-auto w-full max-w-[25rem]">
      {/* The lanyard strap and clip. */}
      <div aria-hidden className="mx-auto h-6 w-9 rounded-t-sm bg-accent-soft" />
      <div aria-hidden className="mx-auto -mt-px h-3 w-14 rounded-pill border border-line-strong bg-card" />
      <motion.div
        initial={reduced ? false : { rotate: -2.5 }}
        animate={{ rotate: 0 }}
        transition={{ type: "spring", stiffness: 120, damping: 9 }}
        style={{ transformOrigin: "50% 0%" }}
        className="-mt-1 overflow-hidden rounded-lg border border-line bg-card shadow-card"
      >
        <div className="flex flex-col items-center bg-inverse px-5 pt-4 pb-5 text-center">
          <span aria-hidden className="h-1.5 w-12 rounded-pill bg-paper" />
          <span
            aria-hidden
            className="mt-4 grid size-20 place-items-center rounded-pill border border-on-inverse-line font-display text-3xl text-on-inverse"
          >
            {initials(name)}
          </span>
          <h2 className="mt-3 font-display text-2xl break-words text-on-inverse">{name}</h2>
          <p className="text-sm text-on-inverse-body">
            {ROLE_LABEL[role]} · since {memberSince(user.date_joined)}
          </p>
        </div>
        <div className="space-y-1 p-5">
          {FIELDS.filter((item) => !item.doctor || user.doctor_profile).map(({ field, label, type }) => (
            <div key={field} className={ROW}>
              <span className="py-1 text-ink-muted">{label}</span>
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
          {user.doctor_profile ? (
            <div className={ROW}>
              <span className="py-1 text-ink-muted">Reg. number</span>
              <span className="py-1 font-mono text-[13px] text-ink-heading">
                {user.doctor_profile.registration_number}
              </span>
            </div>
          ) : null}
          <p className="border-t border-line-soft pt-3 text-xs text-ink-muted">
            Click any line to change it.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
