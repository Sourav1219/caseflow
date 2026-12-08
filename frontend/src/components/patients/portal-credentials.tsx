"use client";

/** Username and temporary password, shown once, with copy buttons and the print action. */
import { CheckIcon, CopyIcon, PrinterIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { WelcomeSlip, type SlipData } from "./welcome-slip";

export function Secret({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      toast.error("Couldn't copy. Select the text instead.");
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-subtle px-4 py-3">
      <div className="min-w-0 text-left">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="font-mono text-base break-all text-ink-heading select-all">{value}</p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${label.toLowerCase()}`}
        onClick={() => void copy()}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </div>
  );
}

export function PortalCredentials({ data }: { data: SlipData }) {
  return (
    <div className="space-y-3">
      <Secret label="Portal username" value={data.username} />
      <Secret label="Temporary password" value={data.temp_password} />
      <p className="text-xs text-ink-muted">
        This password is shown only now. Print or note it before leaving; a new one can be issued later.
      </p>
      <Button className="w-full" onClick={() => window.print()}>
        <PrinterIcon /> Print welcome slip
      </Button>
      <WelcomeSlip data={data} />
    </div>
  );
}
