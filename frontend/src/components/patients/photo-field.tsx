"use client";

/** Photo picker with preview. The image is shrunk to 512 px in the browser before upload. */
import { CameraIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { resizeImage } from "@/lib/image";

import { PatientAvatar } from "./patient-avatar";

export function PhotoField({
  name,
  currentUrl,
  value,
  onChange,
  error,
}: {
  name: string;
  currentUrl?: string | null;
  value: File | null;
  onChange: (file: File | null) => void;
  /** Server-side message for the photo field. */
  error?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!value) return;
    const url = URL.createObjectURL(value);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL must be revoked with the effect
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreview(null);
    };
  }, [value]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setWorking(true);
    try {
      onChange(await resizeImage(file, 512));
    } catch {
      setProblem("That file couldn't be read as an image. Try a JPG or PNG.");
    }
    setWorking(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <PatientAvatar
        name={name || "New patient"}
        photoUrl={preview ?? currentUrl}
        className="size-20 text-xl"
      />
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
            {working ? <Spinner /> : <CameraIcon />}
            {value || currentUrl ? "Change photo" : "Add photo"}
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
                if (input.current) input.current.value = "";
              }}
            >
              Undo
            </Button>
          ) : null}
        </div>
        <p id={`${id}-help`} className="text-xs text-ink-muted">
          Optional. JPG or PNG; resized to 512 px.
        </p>
        <p role="alert" className="text-xs text-alert-foreground">
          {problem ?? error}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Patient photo"
        aria-describedby={`${id}-help`}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
    </div>
  );
}
