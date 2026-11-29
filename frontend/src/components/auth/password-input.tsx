"use client";

/** Password field with a show/hide button. Takes the usual input props (works with react-hook-form). */
import { useState, type ComponentProps } from "react";

import { EyeIcon } from "@/components/fx/animated-icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input type={shown ? "text" : "password"} className={cn("pr-11", className)} {...props} />
      <button
        type="button"
        onClick={() => setShown((value) => !value)}
        aria-label="Show password"
        aria-pressed={shown}
        className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:text-ink-heading"
      >
        <EyeIcon crossed={shown} />
      </button>
    </div>
  );
}
