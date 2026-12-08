"use client";

/**
 * StaffSheet: one person, opened from the rota. Status, sign-in details, contact, the doctor's
 * qualification and registration, their week in words, and every account action (edit details and
 * hours, reset password, deactivate or reactivate, delete an account that was never used). The page
 * runs the actions (confirmations and dialogs stay in StaffPage); the sheet closes first so only one
 * overlay is ever open.
 */
import { formatDistanceToNow } from "date-fns";
import { BanIcon, CircleCheckIcon, KeyRoundIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";

import { initials } from "@/components/shell/user-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { weekSummary, type ClinicWeek } from "@/lib/staff/rota";
import type { Staff } from "@/lib/staff/types";

import { staffName, staffRoleLine } from "./staff-rota";

export type StaffAction = "edit" | "reset" | "deactivate" | "activate" | "delete";

export function StatusBadge({ staff }: { staff: Staff }) {
  if (!staff.is_active)
    return (
      <Badge variant="secondary">
        <BanIcon aria-hidden /> Deactivated
      </Badge>
    );
  if (staff.must_change_password)
    return (
      <Badge variant="warning">
        <KeyRoundIcon aria-hidden /> Temporary password
      </Badge>
    );
  return (
    <Badge variant="success">
      <CircleCheckIcon aria-hidden /> Active
    </Badge>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink-heading">{children}</dd>
    </div>
  );
}

export function StaffSheet({
  staff,
  week,
  onClose,
  onAction,
}: {
  staff: Staff | null;
  week: ClinicWeek;
  onClose: () => void;
  onAction: (action: StaffAction, staff: Staff) => void;
}) {
  const summary = staff ? weekSummary(staff, week) : "";
  return (
    <Sheet open={staff !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto">
        {staff ? (
          <>
            <SheetHeader className="gap-3">
              <span
                aria-hidden
                className="grid size-14 place-items-center rounded-pill bg-accent-soft text-lg font-medium text-accent-text"
              >
                {initials(staff.full_name)}
              </span>
              <div>
                <SheetTitle className="font-display text-2xl">{staffName(staff)}</SheetTitle>
                <SheetDescription>{staffRoleLine(staff)}</SheetDescription>
              </div>
              <div>
                <StatusBadge staff={staff} />
              </div>
            </SheetHeader>

            <dl className="divide-y divide-line-soft px-4 text-sm">
              <Fact label="Hours">{summary.charAt(0).toUpperCase() + summary.slice(1)}</Fact>
              <Fact label="Username">
                <span className="font-mono">{staff.username}</span>
              </Fact>
              <Fact label="Last sign-in">
                {staff.last_login
                  ? formatDistanceToNow(new Date(staff.last_login), { addSuffix: true })
                  : "Never"}
              </Fact>
              <Fact label="Email">{staff.email || "Not given"}</Fact>
              <Fact label="Phone">
                {staff.phone ? <span className="font-mono">{staff.phone}</span> : "Not given"}
              </Fact>
              {staff.doctor_profile?.qualification ? (
                <Fact label="Qualification">{staff.doctor_profile.qualification}</Fact>
              ) : null}
              {staff.doctor_profile?.registration_number ? (
                <Fact label="Registration">
                  <span className="font-mono">{staff.doctor_profile.registration_number}</span>
                </Fact>
              ) : null}
            </dl>

            <div className="mt-2 flex flex-col gap-2 px-4 pb-6">
              <Button onClick={() => onAction("edit", staff)}>
                <PencilIcon /> Edit details{staff.role === "DOCTOR" ? " and hours" : ""}
              </Button>
              <Button variant="outline" onClick={() => onAction("reset", staff)}>
                <KeyRoundIcon /> Reset password
              </Button>
              {staff.is_active ? (
                <Button variant="outline" onClick={() => onAction("deactivate", staff)}>
                  <BanIcon /> Deactivate
                </Button>
              ) : (
                <Button variant="outline" onClick={() => onAction("activate", staff)}>
                  <RotateCcwIcon /> Reactivate
                </Button>
              )}
              {staff.can_delete ? (
                <Button
                  variant="ghost"
                  className="text-status-urgent-text"
                  onClick={() => onAction("delete", staff)}
                >
                  <Trash2Icon /> Delete account
                </Button>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">
                  This account has been used, so it can&apos;t be deleted: the audit log keeps who did what.
                  Deactivate it instead.
                </p>
              )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
