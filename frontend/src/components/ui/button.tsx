import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

import { Spinner } from "@/components/ui/spinner"

/**
 * CaseFlow button: pill shape, comfortable 40px default, gentle press. Colours come only from the
 * Sage and paper tokens (primary = pine; in dark mode the only light fill allowed).
 */
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-pill border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/35 active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 motion-reduce:transition-none motion-reduce:active:scale-100 in-data-[slot=button-group]:rounded-md [&_[data-icon=inline-end]]:transition-transform [&_[data-icon=inline-end]]:duration-200 hover:[&_[data-icon=inline-end]]:translate-x-0.5 motion-reduce:hover:[&_[data-icon=inline-end]]:translate-x-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /** Main action (one per area). */
        default: "bg-primary text-primary-foreground shadow-highlight hover:bg-primary-hover",
        /** Guide "secondary button": card surface, strong hairline. */
        outline:
          "border-line-strong bg-card text-ink-heading hover:border-ink-muted/40 hover:bg-subtle aria-expanded:bg-subtle",
        /** Quiet filled button on the mist surface. */
        secondary: "bg-mist text-ink-heading hover:bg-subtle aria-expanded:bg-subtle",
        ghost: "text-ink-body hover:bg-subtle hover:text-ink-heading aria-expanded:bg-subtle",
        destructive:
          "bg-alert text-alert-foreground hover:bg-alert/75 focus-visible:ring-destructive/25",
        /** Text link style (clay, the guide's link colour). */
        link: "h-auto rounded-none px-0 text-clay-text underline-offset-4 hover:underline",
        /** For buttons placed on dark `bg-inverse` sections. */
        inverse: "bg-on-inverse text-inverse hover:bg-on-inverse/90",
      },
      size: {
        default:
          "h-10 gap-2 px-5 text-sm has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-7 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3.5 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-6 text-[15px] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        icon: "size-10",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Shows a spinner and disables the button (ignored with asChild). */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      disabled={asChild ? disabled : disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Spinner data-icon="inline-start" />}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
