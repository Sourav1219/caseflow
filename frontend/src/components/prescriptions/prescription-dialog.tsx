"use client";

/** The finished prescription: PDF preview, Download, Print and "Share on WhatsApp". The WhatsApp
 * message only points to the patient portal; the file is never attached or linked. */
import { useQuery } from "@tanstack/react-query";
import { DownloadIcon, MessageCircleIcon, PrinterIcon } from "lucide-react";
import { useCallback, useRef } from "react";

import { usePatient } from "@/components/patients/use-patient";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useBlobUrlRef } from "@/hooks/use-blob-url";
import { useMounted } from "@/hooks/use-mounted";
import { api, type ApiError } from "@/lib/api";
import type { ClinicSettings } from "@/lib/patients/types";

/** wa.me wants digits with the country code; a bare 10-digit number is an Indian mobile. */
function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

export function PrescriptionDialog({
  open,
  onOpenChange,
  prescriptionId,
  patientId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prescriptionId: number;
  patientId: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92dvh] max-w-3xl flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Prescription ready</DialogTitle>
          <DialogDescription>Check it, then download, print or tell the patient.</DialogDescription>
        </DialogHeader>
        {open ? <Preview prescriptionId={prescriptionId} patientId={patientId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Preview({ prescriptionId, patientId }: { prescriptionId: number; patientId: number }) {
  const mounted = useMounted();
  const patient = usePatient(patientId);
  const clinic = useQuery({
    queryKey: ["clinic-settings"],
    queryFn: () => api.get<ClinicSettings>("/api/clinic-settings/"),
  });
  const pdf = useQuery<Blob, ApiError>({
    queryKey: ["prescription-pdf", prescriptionId],
    queryFn: () => api.get<Blob>(`/api/prescriptions/${prescriptionId}/pdf/`, { responseType: "blob" }),
    // Each fetch is logged as an export, so fetch once per opening.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const frame = useRef<HTMLIFrameElement | null>(null);
  const frameRef = useBlobUrlRef<HTMLIFrameElement>(pdf.data, "src");
  const linkRef = useBlobUrlRef<HTMLAnchorElement>(pdf.data, "href");
  // Stable, so a re-render doesn't give the frame a new URL (which would reload the PDF).
  const setFrame = useCallback(
    (node: HTMLIFrameElement | null) => {
      frame.current = node;
      return frameRef(node);
    },
    [frameRef],
  );

  const phone = patient.data?.phone ?? "";
  const message =
    mounted && patient.data
      ? `Hello ${patient.data.first_name}, your prescription from ${clinic.data?.name ?? "the clinic"} is ready. Log in to the patient portal to see it: ${window.location.origin}/portal`
      : "";

  return (
    <>
      <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-line bg-subtle">
        {pdf.isPending ? (
          <Skeleton className="size-full" />
        ) : pdf.isError ? (
          <p className="p-6 text-sm text-status-urgent-text">
            The prescription couldn&apos;t be generated: {pdf.error.detail}
          </p>
        ) : (
          <iframe ref={setFrame} title="Prescription preview" className="size-full" />
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {phone ? (
          <Button asChild variant="outline" size="sm">
            <a
              href={`https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircleIcon /> Share on WhatsApp
            </a>
          </Button>
        ) : null}
        {pdf.data ? (
          <Button asChild variant="outline" size="sm">
            <a ref={linkRef} download={`prescription-${patient.data?.patient_id ?? prescriptionId}.pdf`}>
              <DownloadIcon /> Download
            </a>
          </Button>
        ) : null}
        <Button size="sm" disabled={!pdf.data} onClick={() => frame.current?.contentWindow?.print()}>
          <PrinterIcon /> Print
        </Button>
      </div>
    </>
  );
}
