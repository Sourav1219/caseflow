"use client";

/**
 * Add or edit a doctor or receptionist. Creating an account returns a temporary password, shown once
 * (StaffPasswordDialog); the person must choose their own at first sign-in. The role is fixed once
 * created (Django refuses a change: make a new account instead).
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { SelectField, TextField } from "@/components/patients/form-controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { api, isApiError } from "@/lib/api";
import {
  STAFF_ROLES,
  staffBody,
  staffDefaults,
  staffSchema,
  type Staff,
  type StaffCreated,
  type StaffFormValues,
} from "@/lib/staff/types";
import { useState } from "react";

import { ScheduleEditor } from "./schedule-editor";

export function StaffDialog({
  staff,
  onClose,
  onCreated,
}: {
  /** Set when editing. */
  staff?: Staff;
  onClose: () => void;
  onCreated: (created: StaffCreated) => void;
}) {
  const queryClient = useQueryClient();
  const editing = Boolean(staff);
  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: staffDefaults(staff),
  });
  const role = useWatch({ control: form.control, name: "role" });
  const [failure, setFailure] = useState<{ message: string | null; attempt: number }>({
    message: null,
    attempt: 0,
  });

  const save = useMutation({
    mutationFn: (values: StaffFormValues) =>
      staff
        ? api.patch<Staff>(`/api/staff/${staff.id}/`, staffBody(values, true))
        : api.post<StaffCreated>("/api/staff/", staffBody(values, false)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      void queryClient.invalidateQueries({ queryKey: ["doctors"] });
      if (staff) {
        toast.success(`${saved.full_name} was updated.`);
        onClose();
      } else {
        onCreated(saved as StaffCreated);
      }
    },
    onError: (error) => {
      if (!isApiError(error)) {
        setFailure((current) => ({ message: "Can't reach the server.", attempt: current.attempt + 1 }));
        return;
      }
      let placed = false;
      for (const [name, messages] of Object.entries(error.errors)) {
        if (name.startsWith("schedules.")) {
          form.setError(name as `schedules.${number}.start_time`, { message: messages.join(" ") });
          placed = true;
          continue;
        }
        const field = name.replace(/^doctor_profile\./, "") as keyof StaffFormValues;
        if (field in form.getValues()) {
          form.setError(field, { message: messages.join(" ") });
          placed = true;
        }
      }
      setFailure((current) => ({
        message: placed ? "Please fix the highlighted fields." : error.detail,
        attempt: current.attempt + 1,
      }));
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{staff ? `Edit ${staff.full_name}` : "Add a staff member"}</DialogTitle>
          <DialogDescription>
            {staff
              ? "Changes apply at once. The role can't be changed; create a new account instead."
              : "They get a temporary password, shown once, and choose their own at first sign-in."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
            className="space-y-4"
          >
            {editing ? null : <SelectField name="role" label="Role" options={STAFF_ROLES} />}
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <TextField name="first_name" label="First name" autoComplete="off" />
              <TextField name="last_name" label="Last name" autoComplete="off" />
              <TextField name="username" label="Username" autoComplete="off" spellCheck={false} />
              <TextField name="phone" label="Phone" type="tel" inputMode="tel" autoComplete="off" />
              <TextField
                name="email"
                label="Email"
                type="email"
                autoComplete="off"
                className="sm:col-span-2"
              />
            </div>
            {role === "DOCTOR" ? (
              <fieldset className="space-y-4 rounded-md border border-line p-4">
                <legend className="px-1 text-sm font-medium text-ink-heading">Doctor profile</legend>
                <TextField name="qualification" label="Qualification" placeholder="e.g. MBBS, MD" />
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <TextField
                    name="specialization"
                    label="Specialization"
                    placeholder="e.g. General medicine"
                  />
                  <TextField name="registration_number" label="Registration number" />
                </div>
              </fieldset>
            ) : null}
            {role === "DOCTOR" ? <ScheduleEditor /> : null}
            <FormAlert {...failure} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={save.isPending}>
                {save.isPending ? "Saving…" : staff ? "Save changes" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
