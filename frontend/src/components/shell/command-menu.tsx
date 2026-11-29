"use client";

/** Search button + Ctrl K (⌘K) dialog. Empty for now; search arrives with the patient screens. */
import { SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandInput, CommandList } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";

export function CommandMenu() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Control+K Meta+K"
        aria-label="Search"
        className="gap-2 text-ink-muted max-sm:size-10 max-sm:border-transparent max-sm:bg-transparent max-sm:px-0"
      >
        <SearchIcon aria-hidden />
        <span className="hidden lg:inline">Search</span>
        <Kbd aria-hidden className="hidden sm:inline-flex">
          Ctrl K
        </Kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search CaseFlow">
        <Command>
          <CommandInput placeholder="Search patients, pages and actions…" />
          <CommandList>
            <CommandEmpty>Search isn&apos;t available yet.</CommandEmpty>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
