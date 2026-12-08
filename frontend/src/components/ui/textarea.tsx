import * as React from "react"
import { cn } from "cn"

import { TEXT_MAX } from "@/lib/validation"

/** Textarea matching Input: grows with content, soft fill, sage focus ring. At most TEXT_MAX characters
 * unless `maxLength` says otherwise (Django refuses longer text). */
function Textarea({ className, maxLength = TEXT_MAX, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      maxLength={maxLength}
      className={cn(
        "flex field-sizing-content min-h-24 w-full rounded-md border border-line-strong bg-subtle px-3.5 py-2.5 text-[15px] leading-relaxed text-ink-heading transition-[color,background-color,border-color,box-shadow] duration-200 outline-none placeholder:text-ink-muted hover:border-ink-muted/45 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
