"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { api, isApiError } from "@/lib/api";
import { ROLE_HOME, type Me } from "@/lib/auth/roles";
import { PASSWORD_MAX, PASSWORD_MAX_MESSAGE, SAME_PASSWORD_MESSAGE } from "@/lib/validation";

import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";
import { StrengthMeter } from "./strength-meter";

const schema = z
  .object({
    old_password: z.string().min(1, "Enter your current password."),
    new_password: z.string().min(8, "Use at least 8 characters.").max(PASSWORD_MAX, PASSWORD_MAX_MESSAGE),
    confirm: z.string().min(1, "Type the new password again."),
  })
  .refine((values) => values.new_password === values.confirm, {
    path: ["confirm"],
    message: "The passwords don't match.",
  })
  .refine((values) => values.new_password !== values.old_password, {
    path: ["new_password"],
    message: SAME_PASSWORD_MESSAGE,
  });

type Values = z.infer<typeof schema>;

/** `onDone` keeps the user on the page (the profile): no redirect, and Cancel instead of "Back". */
export function ChangePasswordForm({ user, onDone }: { user: Me; onDone?: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<{ message: string | null; attempt: number }>({
    message: null,
    attempt: 0,
  });
  const [busy, setBusy] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { old_password: "", new_password: "", confirm: "" },
  });
  const newPassword = useWatch({ control: form.control, name: "new_password" });
  const forced = user.must_change_password;

  const fail = (message: string) => setFailure((value) => ({ message, attempt: value.attempt + 1 }));

  const onSubmit = form.handleSubmit(async ({ old_password, new_password }) => {
    setFailure((value) => ({ ...value, message: null }));
    setBusy(true);
    try {
      await api.post("/api/auth/change-password/", { old_password, new_password });
    } catch (error) {
      setBusy(false);
      if (!isApiError(error)) return fail("Can't reach the server. Try again.");
      // Django's password rules come back per field: show them where they belong.
      let placed = false;
      for (const name of ["old_password", "new_password"] as const) {
        const messages = error.errors[name];
        if (!messages) continue;
        form.setError(name, { message: messages.join(" ") });
        placed = true;
      }
      return fail(placed ? "Please fix the highlighted field." : error.detail);
    }
    toast.success("Password changed. Other devices have been logged out.");
    if (onDone) {
      setBusy(false);
      form.reset();
      onDone();
      return;
    }
    queryClient.clear();
    window.location.assign(ROLE_HOME[user.role]);
  });

  const logout = async () => {
    try {
      await api.post("/api/auth/logout/");
    } catch {
      return fail("Couldn't log out. Try again.");
    }
    queryClient.clear();
    window.location.replace("/login");
  };

  return (
    <Form {...form}>
      <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
        <FormAlert {...failure} />
        {/* Lets password managers file the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        <FormField
          control={form.control}
          name="old_password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{forced ? "Temporary password" : "Current password"}</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="new_password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <StrengthMeter id="new-password-strength" password={newPassword} />
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirm"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm new password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {busy ? "Saving…" : "Change password"}
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" className="w-full" onClick={onDone}>
            Cancel
          </Button>
        ) : forced ? (
          <Button type="button" variant="ghost" className="w-full" onClick={() => void logout()}>
            Log out instead
          </Button>
        ) : (
          <Button asChild variant="ghost" className="w-full">
            <Link href={ROLE_HOME[user.role]}>Back to dashboard</Link>
          </Button>
        )}
      </form>
    </Form>
  );
}
