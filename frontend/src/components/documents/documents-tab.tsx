"use client";

/** The Documents tab: upload, a grid of thumbnails filtered by category, a preview dialog (image
 * lightbox or the browser's PDF viewer) and delete with confirmation. Staff only. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DownloadIcon, FileTextIcon, FolderIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useBlobUrlRef } from "@/hooks/use-blob-url";
import { api, isApiError, type ApiError } from "@/lib/api";
import {
  CATEGORIES,
  fileSize,
  isPdf,
  type DocumentCategory,
  type PatientDocument,
} from "@/lib/documents/files";
import { formatDate, labelOf } from "@/lib/patients/format";
import type { Paginated } from "@/lib/patients/types";
import { cn } from "@/lib/utils";

import { DocumentUpload } from "./document-upload";

export function DocumentsTab({ patientId }: { patientId: number }) {
  const [filter, setFilter] = useState<DocumentCategory | "">("");
  const [viewing, setViewing] = useState<PatientDocument | null>(null);
  const [deleting, setDeleting] = useState<PatientDocument | null>(null);
  const documents = useQuery<Paginated<PatientDocument>, ApiError>({
    queryKey: ["patient", patientId, "documents"],
    queryFn: () =>
      api.get<Paginated<PatientDocument>>("/api/documents/", {
        params: { patient: patientId, page_size: 100 },
      }),
  });
  const all = documents.data?.results ?? [];
  const shown = filter ? all.filter((doc) => doc.category === filter) : all;

  return (
    <div className="space-y-4">
      <DocumentUpload patientId={patientId} />

      {all.length ? (
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-1.5">
          {[{ value: "" as const, label: "All" }, ...CATEGORIES].map((category) => {
            const count = category.value
              ? all.filter((doc) => doc.category === category.value).length
              : all.length;
            const active = filter === category.value;
            return (
              <button
                key={category.label}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(category.value)}
                className={cn(
                  "h-8 rounded-pill border px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-transparent bg-accent-soft font-medium text-accent-text"
                    : "border-line-strong bg-card text-ink-muted hover:bg-subtle",
                )}
              >
                {category.label} <span className="font-mono">{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {documents.isPending ? (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 rounded-lg" />
          ))}
        </div>
      ) : documents.isError ? (
        <p className="text-sm text-status-urgent-text">{documents.error.detail}</p>
      ) : !shown.length ? (
        <Empty className="rounded-lg border border-line bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{all.length ? "Nothing in this category" : "No documents yet"}</EmptyTitle>
            <EmptyDescription>Uploaded reports and scans appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((doc) => (
            <li
              key={doc.id}
              className="overflow-hidden rounded-lg border border-line bg-card shadow-highlight"
            >
              <button
                type="button"
                onClick={() => setViewing(doc)}
                aria-label={`Open ${doc.title}`}
                className="grid aspect-[4/3] w-full place-items-center overflow-hidden bg-subtle outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                {isPdf(doc.file_name) ? (
                  <span className="flex flex-col items-center gap-1 text-ink-muted">
                    <FileTextIcon aria-hidden className="size-10" />
                    <span className="font-mono text-[11px]">PDF</span>
                  </span>
                ) : (
                  // A private, permission-checked preview: next/image can't send the session cookie.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${doc.id}/thumbnail/`}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover dark:brightness-[.92]"
                  />
                )}
              </button>
              <div className="space-y-1.5 p-3">
                <p className="truncate text-sm font-medium text-ink-heading" title={doc.title}>
                  {doc.title}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary">{labelOf(CATEGORIES, doc.category)}</Badge>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${doc.title}`}
                    onClick={() => setDeleting(doc)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                <p className="truncate text-xs text-ink-muted">
                  {formatDate(doc.created_at)}
                  {doc.uploaded_by_name ? ` · ${doc.uploaded_by_name}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {documents.data && documents.data.count > all.length ? (
        <p className="text-xs text-ink-muted">Showing the newest {all.length} documents.</p>
      ) : null}

      <Viewer doc={viewing} onClose={() => setViewing(null)} />
      <ConfirmDelete patientId={patientId} doc={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function Viewer({ doc, onClose }: { doc: PatientDocument | null; onClose: () => void }) {
  return (
    <Dialog open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[90dvh] max-w-4xl flex-col sm:max-w-4xl">
        {doc ? <ViewerBody key={doc.id} doc={doc} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ViewerBody({ doc }: { doc: PatientDocument }) {
  const file = useQuery<Blob, ApiError>({
    queryKey: ["document-file", doc.id],
    queryFn: () => api.get<Blob>(doc.download_url, { responseType: "blob" }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const srcRef = useBlobUrlRef<HTMLElement>(file.data, "src");
  const linkRef = useBlobUrlRef<HTMLAnchorElement>(file.data, "href");

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate pr-8">{doc.title}</DialogTitle>
        <DialogDescription>
          {labelOf(CATEGORIES, doc.category)} · {formatDate(doc.created_at)} · {fileSize(doc.file_size)}
        </DialogDescription>
      </DialogHeader>
      <div className="grid min-h-0 flex-1 place-items-center overflow-hidden rounded-md border border-line bg-subtle">
        {file.isPending ? (
          <Skeleton className="size-full" />
        ) : file.isError ? (
          <p className="p-6 text-sm text-status-urgent-text">{file.error.detail}</p>
        ) : isPdf(doc.file_name) ? (
          <iframe ref={srcRef} title={doc.title} className="size-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={srcRef}
            alt={doc.title}
            className="max-h-full max-w-full object-contain dark:brightness-[.92]"
          />
        )}
      </div>
      {file.data ? (
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <a ref={linkRef} download={doc.file_name}>
              <DownloadIcon /> Download
            </a>
          </Button>
        </div>
      ) : null}
    </>
  );
}

function ConfirmDelete({
  patientId,
  doc,
  onClose,
}: {
  patientId: number;
  doc: PatientDocument | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await api.delete(`/api/documents/${doc.id}/`);
      await queryClient.invalidateQueries({ queryKey: ["patient", patientId, "documents"] });
      toast.success("Document deleted.");
      onClose();
    } catch (error) {
      toast.error(isApiError(error) ? error.detail : "The document couldn't be deleted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={doc !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this document?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{doc?.title}&rdquo; and its file are removed for good. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(event) => {
              event.preventDefault();
              void remove();
            }}
          >
            {busy ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
