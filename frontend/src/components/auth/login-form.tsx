"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { api, isApiError } from "@/lib/api";
import { afterLoginPath, type Me } from "@/lib/auth/roles";
import { PASSWORD_MAX, PASSWORD_MAX_MESSAGE } from "@/lib/validation";

import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";

const schema = z.object({
  username_or_email: z.string().trim().min(1, "Enter your username or email."),
  password: z.string().min(1, "Enter your password.").max(PASSWORD_MAX, PASSWORD_MAX_MESSAGE),
});

type Values = z.infer<typeof schema>;

function messageFor(error: unknown): string {
  if (!isApiError(error)) return "Can't reach the server. Check your connection and try again.";
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (error.status >= 500) return "The server had a problem. Is the backend running? Try again.";
  return error.detail;
}

export function LoginForm() {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<{ message: string | null; attempt: number }>({
    message: null,
    attempt: 0,
  });
  const [leaving, setLeaving] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { username_or_email: "", password: "" },
  });

  // Get the CSRF cookie before the first submit. If this fails, the submit tries again itself.
  useEffect(() => {
    void fetch("/api/auth/csrf/", { credentials: "include" }).catch(() => {});
  }, []);

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure((value) => ({ ...value, message: null }));
    try {
      const user = await api.post<Me>("/api/auth/login/", values);
      setLeaving(true);
      queryClient.clear();
      const next = new URLSearchParams(window.location.search).get("next");
      // A full navigation, so nothing cached from an earlier session is reused.
      window.location.assign(
        user.must_change_password ? "/change-password" : afterLoginPath(user.role, next),
      );
    } catch (error) {
      setFailure((value) => ({ message: messageFor(error), attempt: value.attempt + 1 }));
    }
  });

  const busy = form.formState.isSubmitting || leaving;

  return (
    <Form {...form}>
      {/* method="post": if the script hasn't loaded yet, the password never lands in the URL. */}
      <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
        <FormAlert {...failure} />
        <FormField
          control={form.control}
          name="username_or_email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username or email</FormLabel>
              <FormControl>
                <Input autoComplete="username" autoCapitalize="none" spellCheck={false} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <p className="text-xs text-ink-muted">
          You stay signed in on this device for up to 7 days. On a shared computer, log out when you finish.
        </p>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {busy ? "Logging in…" : "Log in"}
          {busy ? null : <ArrowIcon />}
        </Button>
      </form>
    </Form>
  );
}
