"use client";

/** Add or edit one history entry. The fields come from the resource's configuration. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import type { FieldErrors } from "@/lib/api";
import { historySchema, type HistoryField } from "@/lib/patients/history-config";

import { SelectField, TextField } from "./form-controls";

export interface EntryDialogProps {
  title: string;
  fields: HistoryField[];
  initial: Record<string, string | boolean>;
  /** Server errors from a save that was rolled back. */
  errors?: FieldErrors;
  message?: string;
  /** The patient's date of birth: history years and dates can't be before it. */
  born?: string | null;
  /** Hide fields that don't apply to the current values. */
  visible?: (field: HistoryField, values: Record<string, unknown>) => boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, unknown>) => void;
}

export function EntryDialog({
  title,
  fields,
  initial,
  errors,
  message,
  visible,
  born,
  onClose,
  onSubmit,
}: EntryDialogProps) {
  const form = useForm<Record<string, string | boolean>>({
    resolver: zodResolver(historySchema(fields, born)) as never,
    defaultValues: initial,
  });
  const values = useWatch({ control: form.control });

  useEffect(() => {
    for (const [name, messages] of Object.entries(errors ?? {}))
      form.setError(name, { message: messages.join(" ") });
  }, [errors, form]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription
            className={message ? "text-alert-foreground" : "sr-only"}
            role={message ? "alert" : undefined}
          >
            {message ?? "Fill in the details and save."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            {fields
              .filter((field) => visible?.(field, values) ?? true)
              .map((field) => {
                if (field.type === "select") {
                  return (
                    <SelectField
                      key={field.name}
                      name={field.name}
                      label={field.label}
                      options={field.options ?? []}
                      optional={!field.required}
                    />
                  );
                }
                if (field.type === "checkbox") {
                  return (
                    <FormField
                      key={field.name}
                      control={form.control}
                      name={field.name}
                      render={({ field: box }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <Checkbox
                              checked={Boolean(box.value)}
                              onCheckedChange={(checked) => box.onChange(checked === true)}
                            />
                          </FormControl>
                          <FormLabel>{field.label}</FormLabel>
                        </FormItem>
                      )}
                    />
                  );
                }
                return (
                  <TextField
                    key={field.name}
                    name={field.name}
                    label={field.label}
                    multiline={field.type === "textarea"}
                    type={field.type === "date" || field.type === "number" ? field.type : "text"}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                  />
                );
              })}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
