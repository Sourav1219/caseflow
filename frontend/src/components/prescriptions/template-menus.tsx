"use client";

/** "Apply template" and "Save as template" for the prescription builder (the doctor's own sets). */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkPlusIcon, ListPlusIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, isApiError, type ApiError } from "@/lib/api";
import type { PrescriptionTemplate } from "@/lib/prescriptions/rx";

const KEY = ["prescription-templates"];

export function ApplyTemplateMenu({ onApply }: { onApply: (template: PrescriptionTemplate) => void }) {
  const [open, setOpen] = useState(false);
  const templates = useQuery<PrescriptionTemplate[], ApiError>({
    queryKey: KEY,
    enabled: open,
    queryFn: () => api.get<PrescriptionTemplate[]>("/api/prescription-templates/"),
  });
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <ListPlusIcon /> Apply template
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Your templates</DropdownMenuLabel>
        {templates.isPending ? (
          <DropdownMenuItem disabled>Loading…</DropdownMenuItem>
        ) : templates.data?.length ? (
          templates.data.map((template) => (
            <DropdownMenuItem key={template.id} onSelect={() => onApply(template)}>
              <span className="min-w-0 flex-1 truncate">{template.name}</span>
              <span className="text-xs text-ink-muted">
                {Array.isArray(template.items) ? template.items.length : 0}
              </span>
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled>None yet</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SaveTemplateButton({ items }: { items: Record<string, unknown>[] }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError("Give the template a name.");
    setBusy(true);
    try {
      await api.post("/api/prescription-templates/", { name: name.trim(), items });
      void queryClient.invalidateQueries({ queryKey: KEY });
      toast.success(`Template "${name.trim()}" saved.`);
      setOpen(false);
      setName("");
    } catch (failure) {
      setError(
        isApiError(failure) ? (failure.fieldError("name") ?? failure.detail) : "Couldn't save the template.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={!items.length}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        <BookmarkPlusIcon /> Save as template
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Save as template</DialogTitle>
            <DialogDescription>
              {items.length} {items.length === 1 ? "medicine" : "medicines"}, for you to reuse.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="template-name">Name</Label>
              <Input
                id="template-name"
                autoFocus
                maxLength={120}
                placeholder="e.g. Viral fever, adult"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                aria-invalid={Boolean(error) || undefined}
              />
              {error ? <p className="text-xs text-status-urgent-text">{error}</p> : null}
            </div>
            <Button type="submit" className="w-full" loading={busy}>
              Save template
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
