"use client";

/**
 * Admin: the clinic's doctors and receptionists, shown as the clinic's week (StaffRota): who works
 * when, and when no doctor is in. Search, filter by role and status, add staff; choosing a person
 * opens StaffSheet with their details and the account actions (edit details and hours, new
 * temporary password, deactivate or reactivate, delete an account that was never used). Accounts
 * that were used are only deactivated, so the audit trail keeps who did what (Django enforces this:
 * `can_delete`).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SearchIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { toast } from "sonner";

import { Secret } from "@/components/patients/portal-credentials";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounced } from "@/hooks/use-debounced";
import { api, isApiError, type ApiError } from "@/lib/api";
import type { ClinicSettings, Paginated } from "@/lib/patients/types";
import { clinicWeek } from "@/lib/staff/rota";
import type { Staff, StaffCreated } from "@/lib/staff/types";
import { cn } from "@/lib/utils";

import { StaffDialog } from "./staff-dialog";
import { StaffRota } from "./staff-rota";
import { StaffSheet, type StaffAction } from "./staff-sheet";

type Pending = { kind: "reset" | "deactivate" | "delete"; staff: Staff } | null;
type Shown = { title: string; username: string; password: string } | null;

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-pill border border-line bg-card p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-8 rounded-pill px-4 text-xs font-medium transition-colors",
            value === option.value
              ? "bg-subtle text-ink-heading shadow-highlight"
              : "text-ink-muted hover:text-ink-heading",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const failed = (error: unknown) => toast.error(isApiError(error) ? error.detail : "Can't reach the server.");

export function StaffPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"" | "DOCTOR" | "RECEPTIONIST">("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [selected, setSelected] = useState<Staff | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [shown, setShown] = useState<Shown>(null);
  // Forget a shown password when the page is left (Next.js keeps visited pages alive).
  useLayoutEffect(() => () => setShown(null), []);
  const term = useDebounced(search.trim(), 300);

  const params = { search: term, role, is_active: status === "active" ? "true" : "false", page_size: 100 };
  const query = useQuery<Paginated<Staff>, ApiError>({
    queryKey: ["staff", params],
    queryFn: ({ signal }) => api.get("/api/staff/", { params, signal }),
    placeholderData: keepPreviousData,
  });

  // Everyone active (for the "when is no doctor in" sentence, which search and filters don't change)
  // and the clinic's opening hours and days.
  const everyone = useQuery<Paginated<Staff>, ApiError>({
    queryKey: ["staff", { is_active: "true", page_size: 100 }],
    queryFn: ({ signal }) =>
      api.get("/api/staff/", { params: { is_active: "true", page_size: 100 }, signal }),
  });
  const clinic = useQuery<ClinicSettings, ApiError>({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get("/api/clinic-settings/"),
  });

  /** From the person's sheet: close it first, then edit, confirm or act. */
  const onAction = (action: StaffAction, staff: Staff) => {
    setSelected(null);
    if (action === "edit") setEditing(staff);
    else if (action === "activate") act.mutate({ kind: "activate", staff });
    else setPending({ kind: action, staff });
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["staff"] });
    void queryClient.invalidateQueries({ queryKey: ["doctors"] });
  };
  const act = useMutation({
    mutationFn: async ({
      kind,
      staff,
    }: {
      kind: "reset" | "deactivate" | "activate" | "delete";
      staff: Staff;
    }) => {
      if (kind === "delete") return api.delete(`/api/staff/${staff.id}/`);
      if (kind === "reset")
        return api.post<{ username: string; temporary_password: string }>(
          `/api/staff/${staff.id}/reset-password/`,
        );
      return api.post(`/api/staff/${staff.id}/${kind}/`);
    },
    onSuccess: (result, { kind, staff }) => {
      refresh();
      setPending(null);
      if (kind === "reset") {
        const login = result as { username: string; temporary_password: string };
        setShown({
          title: `New password for ${staff.full_name}`,
          username: login.username,
          password: login.temporary_password,
        });
      } else {
        const done = { deactivate: "deactivated", activate: "reactivated", delete: "deleted" }[kind];
        toast.success(`${staff.full_name} was ${done}.`);
      }
    },
    onError: failed,
  });

  const created = (staff: StaffCreated) => {
    setEditing(null);
    setShown({
      title: `${staff.full_name} can now sign in`,
      username: staff.username,
      password: staff.temporary_password,
    });
  };

  const rows = query.data?.results ?? [];
  const filtered = Boolean(term || role);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <SearchIcon
            aria-hidden
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            aria-label="Search staff by name, username, email or phone"
            placeholder="Search name, username, email or phone"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={() => setEditing("new")}>
          <UserPlusIcon /> Add staff
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Role"
          value={role}
          onChange={setRole}
          options={[
            { value: "", label: "Everyone" },
            { value: "DOCTOR", label: "Doctors" },
            { value: "RECEPTIONIST", label: "Receptionists" },
          ]}
        />
        <Segmented
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Deactivated" },
          ]}
        />
      </div>

      {query.isError ? (
        <Empty className="rounded-lg border border-line bg-card">
          <EmptyHeader>
            <EmptyTitle>Couldn&apos;t load staff</EmptyTitle>
            <EmptyDescription>{query.error.detail}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : query.isPending || !clinic.data ? (
        <Skeleton className="h-72 rounded-lg" />
      ) : rows.length === 0 ? (
        <Empty className="rounded-lg border border-line bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>
              {filtered ? "Nobody matches" : status === "active" ? "No staff yet" : "No deactivated accounts"}
            </EmptyTitle>
            <EmptyDescription>
              {filtered
                ? "Try another name, or show everyone."
                : status === "active"
                  ? "Add the clinic's doctors and receptionists so they can sign in."
                  : "Accounts you deactivate appear here, ready to be reactivated."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className={cn(
            "rounded-lg border border-line bg-card p-6 shadow-highlight",
            query.isPlaceholderData && "opacity-60 transition-opacity",
          )}
          aria-busy={query.isFetching}
        >
          <StaffRota
            rows={rows}
            everyone={everyone.data?.results ?? []}
            week={clinicWeek(clinic.data)}
            showCoverage={status === "active" && role !== "RECEPTIONIST" && Boolean(everyone.data)}
            onOpen={setSelected}
          />
        </div>
      )}
      <p className="text-xs text-ink-muted">
        An account that has been used can&apos;t be deleted, so the audit log keeps who did what. Deactivate
        it instead: the person can no longer sign in.
      </p>

      {clinic.data ? (
        <StaffSheet
          staff={selected}
          week={clinicWeek(clinic.data)}
          onClose={() => setSelected(null)}
          onAction={onAction}
        />
      ) : null}

      {editing ? (
        <StaffDialog
          staff={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onCreated={created}
        />
      ) : null}

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          {pending ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {pending.kind === "reset"
                    ? `Reset ${pending.staff.full_name}'s password?`
                    : pending.kind === "deactivate"
                      ? `Deactivate ${pending.staff.full_name}?`
                      : `Delete ${pending.staff.full_name}'s account?`}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {pending.kind === "reset"
                    ? "Their current password stops working and they are signed out everywhere. A temporary password is shown once; they choose a new one at their next sign-in."
                    : pending.kind === "deactivate"
                      ? "They are signed out and can't sign in until you reactivate the account. Their visits, appointments and audit history stay as they are."
                      : "This account was never used, so it can be removed for good. This can't be undone."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  variant={pending.kind === "delete" ? "destructive" : "default"}
                  loading={act.isPending}
                  onClick={() => act.mutate(pending)}
                >
                  {pending.kind === "reset"
                    ? "Reset password"
                    : pending.kind === "deactivate"
                      ? "Deactivate"
                      : "Delete account"}
                </Button>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={shown !== null} onOpenChange={(open) => !open && setShown(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{shown?.title}</DialogTitle>
            <DialogDescription>
              Share these privately. The password is shown only now; they must choose their own at first
              sign-in.
            </DialogDescription>
          </DialogHeader>
          {shown ? (
            <div className="space-y-3">
              <Secret label="Username" value={shown.username} />
              <Secret label="Temporary password" value={shown.password} />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
