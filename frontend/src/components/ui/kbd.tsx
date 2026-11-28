import { cn } from "cn"

function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-6 w-fit min-w-6 items-center justify-center gap-1 rounded-[6px] border border-line-strong bg-card px-1.5 font-mono text-[11px] font-medium text-ink-muted shadow-highlight select-none in-data-[slot=tooltip-content]:border-on-inverse-line in-data-[slot=tooltip-content]:bg-inverse-raised in-data-[slot=tooltip-content]:text-on-inverse-body [&_svg:not([class*='size-'])]:size-3",
        className
      )}
      {...props}
    />
  )
}

function KbdGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  )
}

export { Kbd, KbdGroup }
