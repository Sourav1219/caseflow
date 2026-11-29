"use client";

/** Fetches the prescription PDF with the patient's session and saves it. */
import { DownloadIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { saveBlob } from "@/lib/appointments/booking";

export function DownloadPrescription({
  url,
  date,
  label = "Download PDF",
  variant = "outline",
  className,
}: {
  url: string;
  date: string;
  label?: string;
  variant?: "outline" | "default" | "ghost";
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      saveBlob(await api.get<Blob>(url, { responseType: "blob" }), `prescription-${date}.pdf`);
    } catch (error) {
      toast.error(isApiError(error) ? error.detail : "The prescription couldn't be downloaded.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" variant={variant} loading={busy} onClick={download} className={className}>
      <DownloadIcon /> {label}
    </Button>
  );
}
