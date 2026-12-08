"use client";

/**
 * The signed-in staff member's editable details: a draft over `useAuth().user`, checks before saving,
 * and PATCH /api/auth/me/. Only what changed is sent; Django's errors land on the matching field.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { api, isApiError } from "@/lib/api";
import type { Me } from "@/lib/auth/roles";
import { isPersonName, MOBILE_MESSAGE, nameMessage, normalizeMobile } from "@/lib/validation";

export interface ProfileDraft {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
}

export type ProfileField = keyof ProfileDraft;
export type ProfileErrors = Partial<Record<ProfileField, string>>;

const DOCTOR_FIELDS: ProfileField[] = ["qualification", "specialization"];

const toDraft = (user: Me): ProfileDraft => ({
  first_name: user.first_name,
  last_name: user.last_name,
  email: user.email,
  phone: user.phone,
  qualification: user.doctor_profile?.qualification ?? "",
  specialization: user.doctor_profile?.specialization ?? "",
});

function validate(draft: ProfileDraft, isDoctor: boolean): ProfileErrors {
  const errors: ProfileErrors = {};
  if (!draft.first_name.trim()) errors.first_name = "Enter the first name.";
  else if (!isPersonName(draft.first_name)) errors.first_name = nameMessage("first name");
  if (draft.last_name.trim() && !isPersonName(draft.last_name)) errors.last_name = nameMessage("last name");
  if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()))
    errors.email = "Enter a valid email address.";
  if (draft.phone.trim() && !normalizeMobile(draft.phone)) errors.phone = MOBILE_MESSAGE;
  if (isDoctor && !draft.qualification) errors.qualification = "Enter your qualification.";
  return errors;
}

export function useProfileDraft() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Partial<ProfileDraft>>({});
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  const saved = toDraft(user);
  const draft = { ...saved, ...edits };
  const changed = (Object.keys(draft) as ProfileField[]).filter((key) => draft[key] !== saved[key]);

  const discard = () => {
    setEdits({});
    setErrors({});
    setFailure(null);
  };

  const mutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {};
      const professional: Record<string, string> = {};
      for (const key of changed) {
        if (DOCTOR_FIELDS.includes(key)) professional[key] = draft[key];
        else body[key] = draft[key];
      }
      if (Object.keys(professional).length) body.doctor_profile = professional;
      return api.patch<Me>("/api/auth/me/", body);
    },
    onSuccess: (me) => {
      queryClient.setQueryData(["me"], me);
      discard();
      toast.success("Your details are saved.");
    },
    onError: (error) => {
      if (!isApiError(error)) return setFailure("Can't reach the server. Try again.");
      const next: ProfileErrors = {};
      for (const [path, messages] of Object.entries(error.errors)) {
        const field = path.split(".").pop() as ProfileField;
        if (field in saved) next[field] = messages.join(" ");
      }
      setErrors(next);
      setFailure(Object.keys(next).length ? "Fix the marked lines, then save again." : error.detail);
    },
  });

  return {
    draft,
    errors,
    failure,
    dirty: changed.length > 0,
    saving: mutation.isPending,
    set: (field: ProfileField, value: string) => {
      setEdits((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
      setFailure(null);
    },
    discard,
    save: () => {
      const found = validate(draft, Boolean(user.doctor_profile));
      setErrors(found);
      if (Object.keys(found).length) return setFailure("Fix the marked lines, then save again.");
      setFailure(null);
      mutation.mutate();
    },
  };
}

export type ProfileForm = ReturnType<typeof useProfileDraft>;
