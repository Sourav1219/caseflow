"use client";

/** Drag-and-drop (or choose) several files, give each a title and category, then upload them one by
 * one with a progress bar each. The same type and size rules as the server are checked first. */
import { useQueryClient } from "@tanstack/react-query";
import { FileTextIcon, ImageIcon, UploadCloudIcon, XIcon } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { NativeSelect } from "@/components/visits/fields";
import { apiUpload, isApiError } from "@/lib/api";
import {
  ACCEPT,
  CATEGORIES,
  fileProblem,
  fileSize,
  isPdf,
  type DocumentCategory,
  type PatientDocument,
} from "@/lib/documents/files";
import { cn } from "@/lib/utils";

interface Queued {
  key: string;
  file: File;
  title: string;
  category: DocumentCategory;
  progress: number;
  state: "ready" | "invalid" | "uploading" | "failed";
  error?: string;
}

let counter = 0;

export interface UploadTarget {
  path: string;
  /** Extra form fields sent with each file (e.g. the patient for staff uploads). */
  fields: Record<string, string>;
  /** Refreshed after each upload. */
  queryKey: readonly unknown[];
}

export function DocumentUpload({ target }: { target: UploadTarget }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const patch = (key: string, change: Partial<Queued>) =>
    setQueue((items) => items.map((item) => (item.key === key ? { ...item, ...change } : item)));

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const added = await Promise.all(
      [...files].map(async (file): Promise<Queued> => {
        const error = await fileProblem(file);
        return {
          key: `f${(counter += 1)}`,
          file,
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 150),
          category: "LAB",
          progress: 0,
          state: error ? "invalid" : "ready",
          error: error ?? undefined,
        };
      }),
    );
    setQueue((items) => [...items, ...added]);
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    if (!busy) void add(event.dataTransfer.files);
  };

  const waiting = queue.filter((item) => item.state === "ready" || item.state === "failed");

  const upload = async () => {
    setBusy(true);
    let done = 0;
    for (const item of waiting) {
      patch(item.key, { state: "uploading", progress: 0, error: undefined });
      const body = new FormData();
      for (const [name, value] of Object.entries(target.fields)) body.set(name, value);
      body.set("title", item.title.trim() || item.file.name);
      body.set("category", item.category);
      body.set("file", item.file);
      try {
        await apiUpload<PatientDocument>(target.path, body, (progress) => patch(item.key, { progress }));
        done += 1;
        await queryClient.invalidateQueries({ queryKey: target.queryKey });
        setQueue((items) => items.filter((other) => other.key !== item.key));
      } catch (error) {
        patch(item.key, {
          state: "failed",
          error: isApiError(error) ? (error.fieldError("file") ?? error.detail) : "The upload failed.",
        });
      }
    }
    setBusy(false);
    if (done) toast.success(`${done} ${done === 1 ? "file" : "files"} uploaded.`);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          "flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors duration-150",
          over ? "border-accent-text bg-accent-soft" : "border-line-strong bg-card",
        )}
      >
        <UploadCloudIcon aria-hidden className="size-7 text-ink-muted" />
        <p className="text-sm text-ink-body">Drop reports and scans here</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          Choose files
        </Button>
        <p className="text-xs text-ink-muted">PDF, JPG, PNG or WEBP, up to 10 MB each</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose files to upload"
          onChange={(event) => {
            void add(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {queue.length ? (
        <div className="space-y-2 rounded-lg border border-line bg-card p-3 shadow-highlight">
          <ul className="space-y-2">
            {queue.map((item, index) => {
              const Icon = isPdf(item.file.name) ? FileTextIcon : ImageIcon;
              const locked = item.state === "uploading" || item.state === "invalid";
              return (
                <li key={item.key} className="rounded-md border border-line-soft p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon aria-hidden className="size-4 shrink-0 text-ink-muted" />
                    <span className="max-w-48 truncate text-xs text-ink-muted">
                      {item.file.name} · {fileSize(item.file.size)}
                    </span>
                    <Input
                      aria-label={`Title of file ${index + 1}`}
                      value={item.title}
                      maxLength={150}
                      disabled={locked}
                      onChange={(event) => patch(item.key, { title: event.target.value })}
                      className="h-8 min-w-40 flex-1"
                    />
                    <NativeSelect
                      aria-label={`Category of file ${index + 1}`}
                      value={item.category}
                      disabled={locked}
                      onChange={(event) =>
                        patch(item.key, { category: event.target.value as DocumentCategory })
                      }
                      className="h-8 text-xs"
                    >
                      {CATEGORIES.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </NativeSelect>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      disabled={item.state === "uploading"}
                      aria-label={`Remove file ${index + 1} from the list`}
                      onClick={() => setQueue((items) => items.filter((other) => other.key !== item.key))}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  {item.state === "uploading" ? (
                    <Progress
                      value={item.progress}
                      aria-label={`Uploading ${item.file.name}`}
                      className="mt-2"
                    />
                  ) : null}
                  {item.error ? (
                    <p role="alert" className="mt-1.5 text-xs text-status-urgent-text">
                      {item.error}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end">
            <Button type="button" size="sm" loading={busy} disabled={!waiting.length} onClick={upload}>
              Upload {waiting.length || ""} {waiting.length === 1 ? "file" : "files"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
