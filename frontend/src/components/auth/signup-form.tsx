"use client";

/**
 * Patient sign-up, in two short steps: about you (name, date of birth, gender, phone), then your login
 * (email, password, consent). Every rule is checked here as you go and again by Django
 * (`apps/accounts/signup.py`), whose messages land on the matching field and step.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { z } from "zod";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useMounted } from "@/hooks/use-mounted";
import { api, isApiError } from "@/lib/api";
import type { Me } from "@/lib/auth/roles";
import { usePrefersReducedMotion } from "@/lib/motion";
import { CLINIC_TIME_ZONE } from "@/lib/patients/format";
import { cn } from "@/lib/utils";
import {
  MAX_AGE,
  mobileField,
  nameField,
  normalizeEmail,
  PASSWORD_MAX,
  PASSWORD_MAX_MESSAGE,
  yearsBetween,
} from "@/lib/validation";

import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";
import { StrengthMeter } from "./strength-meter";

const MIN_AGE = 18;
const GENDERS = [
  { value: "FEMALE", label: "Female" },
  { value: "MALE", label: "Male" },
  { value: "OTHER", label: "Other" },
] as const;

/** Today in clinic time as YYYY-MM-DD. */
const clinicToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TIME_ZONE }).format(new Date());

const schema = z
  .object({
    // Names and the mobile number follow the shared rules (lib/validation.ts, as Django checks them).
    first_name: nameField("first name"),
    last_name: nameField("last name", false),
    date_of_birth: z
      .string()
      .min(1, "Enter your date of birth.")
      .superRefine((value, ctx) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))
          return ctx.addIssue({ code: "custom", message: "Enter a real date." });
        const today = clinicToday();
        if (value > today)
          return ctx.addIssue({ code: "custom", message: "Date of birth can't be in the future." });
        const age = yearsBetween(value, today);
        if (age > MAX_AGE) ctx.addIssue({ code: "custom", message: "Check the year of birth." });
        else if (age < MIN_AGE)
          ctx.addIssue({
            code: "custom",
            message: `You need to be ${MIN_AGE} or older to make an account. A parent or guardian can register a child at the front desk.`,
          });
      }),
    gender: z.enum(["FEMALE", "MALE", "OTHER"], { message: "Choose one." }),
    phone: mobileField,
    email: z
      .string()
      .trim()
      .min(1, "Enter your email: you can log in with it.")
      .email("Enter a valid email.")
      .transform(normalizeEmail),
    password: z.string(),
    confirm: z.string(),
    accept_terms: z.boolean().refine(Boolean, "Please agree to continue."),
  })
  .superRefine((values, ctx) => {
    if (values.password.length < 8)
      ctx.addIssue({ code: "custom", path: ["password"], message: "Use at least 8 characters." });
    else if (values.password.length > PASSWORD_MAX)
      ctx.addIssue({ code: "custom", path: ["password"], message: PASSWORD_MAX_MESSAGE });
    else if (/^\d+$/.test(values.password))
      ctx.addIssue({ code: "custom", path: ["password"], message: "Use letters as well as numbers." });
    if (values.confirm !== values.password)
      ctx.addIssue({ code: "custom", path: ["confirm"], message: "The passwords don't match." });
  });

type Values = z.infer<typeof schema>;
type Field = FieldPath<Values>;

const STEPS: { title: string; fields: Field[] }[] = [
  { title: "About you", fields: ["first_name", "last_name", "date_of_birth", "gender", "phone"] },
  { title: "Your login", fields: ["email", "password", "confirm", "accept_terms"] },
];

function stepOf(field: string): number {
  return STEPS.findIndex((step) => step.fields.includes(field as Field));
}

function Welcome({ user }: { user: Me }) {
  return (
    <div className="space-y-6 text-center">
      <span className="mx-auto grid size-14 animate-cell-in place-items-center rounded-pill bg-success text-success-foreground">
        <CheckIcon aria-hidden className="size-7" />
      </span>
      <div>
        <h2 className="font-display text-3xl">Welcome, {user.first_name}</h2>
        <p className="mt-2 text-sm text-ink-muted">Your account is ready. Your patient ID is</p>
        <p className="mx-auto mt-2 w-fit rounded-pill bg-accent-soft px-4 py-1.5 font-mono text-lg text-accent-text">
          {user.patient_id}
        </p>
        <p className="mt-3 text-sm text-ink-muted">
          Log in with this ID or your email. The front desk can also find you by it.
        </p>
      </div>
      <Button
        size="lg"
        className="w-full"
        // A full navigation after signing in, so nothing cached from before the session is reused.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        onClick={() => window.location.assign("/portal")}
      >
        Go to your portal <ArrowIcon />
      </Button>
    </div>
  );
}

export function SignupForm() {
  const queryClient = useQueryClient();
  const reduced = usePrefersReducedMotion();
  const mounted = useMounted(); // today's date only in the browser (not while prerendering)
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<Me | null>(null);
  const [failure, setFailure] = useState<{ message: string | null; attempt: number }>({
    message: null,
    attempt: 0,
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      first_name: "",
      last_name: "",
      date_of_birth: "",
      phone: "",
      email: "",
      password: "",
      confirm: "",
      accept_terms: false,
    },
  });
  const password = useWatch({ control: form.control, name: "password" });

  // CSRF cookie before the first submit.
  useEffect(() => {
    void fetch("/api/auth/csrf/", { credentials: "include" }).catch(() => {});
  }, []);

  const fail = (message: string) => setFailure((value) => ({ message, attempt: value.attempt + 1 }));

  const next = async () => {
    if (await form.trigger(STEPS[0].fields, { shouldFocus: true })) {
      setFailure((value) => ({ ...value, message: null }));
      setStep(1);
    }
  };

  const onSubmit = form.handleSubmit(
    async (values) => {
      setFailure((value) => ({ ...value, message: null }));
      try {
        const me = await api.post<Me>("/api/auth/signup/", {
          first_name: values.first_name,
          last_name: values.last_name,
          date_of_birth: values.date_of_birth,
          gender: values.gender,
          phone: values.phone,
          email: values.email,
          password: values.password,
          accept_terms: values.accept_terms,
        });
        queryClient.clear();
        setCreated(me);
      } catch (error) {
        if (!isApiError(error)) return fail("Can't reach the server. Check your connection and try again.");
        if (error.status === 429)
          return fail("Too many sign-ups from this network. Try again in an hour, or ask the front desk.");
        let first = STEPS.length;
        for (const [name, messages] of Object.entries(error.errors)) {
          const at = stepOf(name);
          if (at < 0) continue;
          form.setError(name as Field, { message: messages.join(" ") });
          first = Math.min(first, at);
        }
        if (first < STEPS.length) {
          setStep(first);
          return fail("Please fix the highlighted field.");
        }
        return fail(error.detail);
      }
    },
    // Errors on the first step (e.g. after editing it from step 2) send you back there.
    (errors) => {
      const at = Math.min(
        ...Object.keys(errors)
          .map(stepOf)
          .filter((index) => index >= 0),
      );
      if (Number.isFinite(at)) setStep(at);
    },
  );

  if (created) return <Welcome user={created} />;

  const busy = form.formState.isSubmitting;
  const slide = reduced
    ? {}
    : {
        initial: { opacity: 0, x: step ? 24 : -24 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: step ? -24 : 24 },
        transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const },
      };

  return (
    <Form {...form}>
      <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <p className="text-xs text-ink-muted">
            Step {step + 1} of {STEPS.length}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5" aria-hidden>
            {STEPS.map((item, index) => (
              <span key={item.title} className="h-1 overflow-hidden rounded-pill bg-line">
                <span
                  className={cn(
                    "block h-full origin-left rounded-pill bg-chart-1 transition-transform duration-300 motion-reduce:transition-none",
                    index <= step ? "scale-x-100" : "scale-x-0",
                  )}
                />
              </span>
            ))}
          </div>
          <h2 className="mt-3 font-sans text-base font-semibold text-ink-heading">{STEPS[step].title}</h2>
        </div>

        <FormAlert {...failure} />

        <AnimatePresence mode="wait" initial={false}>
          {step === 0 ? (
            <motion.div key="about" {...slide} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="first_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>First name</FormLabel>
                      <FormControl>
                        <Input autoComplete="given-name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="last_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Last name <span className="font-normal text-ink-muted">(optional)</span>
                      </FormLabel>
                      <FormControl>
                        <Input autoComplete="family-name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="date_of_birth"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date of birth</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        autoComplete="bday"
                        min="1900-01-01"
                        max={mounted ? clinicToday() : undefined}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="gender"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel asChild>
                      <span>Gender</span>
                    </FormLabel>
                    <div
                      role="radiogroup"
                      aria-label="Gender"
                      className="grid grid-cols-3 gap-1 rounded-pill border border-line bg-card p-1"
                    >
                      {GENDERS.map((option) => (
                        <label key={option.value} className="relative">
                          <input
                            type="radio"
                            name={field.name}
                            value={option.value}
                            checked={field.value === option.value}
                            onChange={() => field.onChange(option.value)}
                            onBlur={field.onBlur}
                            className="peer sr-only"
                          />
                          <span className="flex h-9 cursor-pointer items-center justify-center rounded-pill text-sm text-ink-muted transition-colors peer-checked:bg-subtle peer-checked:font-medium peer-checked:text-ink-heading peer-checked:shadow-highlight peer-focus-visible:shadow-[var(--focus-ring)] hover:text-ink-heading">
                            {option.label}
                          </span>
                        </label>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mobile number</FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        placeholder="98765 43210"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="button" size="lg" className="w-full" onClick={() => void next()}>
                Continue <ArrowIcon />
              </Button>
            </motion.div>
          ) : (
            <motion.div key="login" {...slide} className="space-y-5">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    {/* FormControl must wrap the input itself, so the label and errors point at it. */}
                    <div className="relative">
                      <FormControl>
                        <Input
                          type="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          {...field}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <>
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <PasswordInput
                          autoComplete="new-password"
                          aria-describedby="signup-strength"
                          {...field}
                        />
                      </FormControl>
                      <StrengthMeter id="signup-strength" password={password} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="confirm"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm password</FormLabel>
                      <FormControl>
                        <PasswordInput autoComplete="new-password" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
              <FormField
                control={form.control}
                name="accept_terms"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-start gap-3">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) => field.onChange(checked === true)}
                          onBlur={field.onBlur}
                          className="mt-0.5"
                        />
                      </FormControl>
                      <FormLabel className="text-sm leading-snug font-normal text-ink-body">
                        I agree that the clinic keeps my details to look after my care and contact me about
                        appointments.
                      </FormLabel>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex gap-3">
                <Button type="button" variant="outline" size="lg" onClick={() => setStep(0)} disabled={busy}>
                  Back
                </Button>
                <Button type="submit" size="lg" className="flex-1" loading={busy}>
                  {busy ? "Creating your account…" : "Create account"}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="text-center text-sm text-ink-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-ochre underline-offset-4 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </Form>
  );
}
