import * as React from "react"
import { cn } from "cn"

/** 40px input: soft subtle fill + strong hairline; turns to card with a sage ring on focus. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-md border border-line-strong bg-subtle px-3.5 py-2 text-[15px] text-ink-heading transition-[color,background-color,border-color,box-shadow] duration-200 outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink-heading placeholder:text-ink-muted hover:border-ink-muted/45 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }
