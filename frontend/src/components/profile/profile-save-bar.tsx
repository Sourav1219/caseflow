"use client";

/**
 * Slides up once something has changed. In a portal, because the page transition's transform would
 * otherwise pin a fixed bar to the page instead of the window.
 */
import { AlertTriangleIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { useMounted } from "@/hooks/use-mounted";

import type { ProfileForm } from "./use-profile-draft";

export function ProfileSaveBar({ form }: { form: ProfileForm }) {
  const mounted = useMounted();
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {form.dirty ? (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          role="region"
          aria-label="Unsaved changes"
          className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-pill bg-inverse py-2 pr-2 pl-5 text-sm text-on-inverse-body shadow-card"
        >
          {form.failure ? (
            <span role="alert" className="flex items-center gap-2 text-on-inverse">
              <AlertTriangleIcon aria-hidden className="size-4 text-on-inverse-accent" /> {form.failure}
            </span>
          ) : (
            <span>You have unsaved changes</span>
          )}
          <Button
            size="sm"
            variant="outline"
            className="border-on-inverse-line bg-transparent text-on-inverse hover:bg-transparent hover:text-on-inverse"
            onClick={form.discard}
            disabled={form.saving}
          >
            Discard
          </Button>
          <Button size="sm" variant="inverse" onClick={form.save} loading={form.saving}>
            {form.saving ? "Saving…" : "Save changes"}
          </Button>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
