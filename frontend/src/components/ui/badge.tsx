import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/**
 * Pill badge. `default` is the guide's chip (accent-soft). Status variants use the soft status pairs;
 * always pair them with an icon or a word so status is never shown by colour alone.
 */
const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-pill border border-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-accent-soft text-accent-text [a]:hover:bg-accent-soft/80",
        secondary: "bg-subtle text-ink-body [a]:hover:bg-mist",
        outline: "border-line-strong text-ink-body [a]:hover:bg-subtle",
        ghost: "text-ink-muted hover:bg-subtle",
        link: "text-clay-text underline-offset-4 hover:underline",
        success: "bg-status-active-bg text-status-active-text",
        warning: "bg-status-waiting-bg text-status-waiting-text",
        destructive: "bg-status-urgent-bg text-status-urgent-text",
        urgent: "bg-status-urgent-bg text-status-urgent-text",
        done: "bg-status-done-bg text-status-done-text",
        alert: "bg-status-alert-bg text-status-alert-text",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
