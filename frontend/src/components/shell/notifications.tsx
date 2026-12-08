"use client";

/** Notifications bell: not shown (top-bar.tsx) until there is something real to notify about. */
import { BellIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function Notifications() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications">
          <BellIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <p className="text-sm font-medium text-ink-heading">Notifications</p>
        <p className="text-sm text-ink-muted">Nothing new. Alerts will appear here in a later update.</p>
      </PopoverContent>
    </Popover>
  );
}
