"use client";

/**
 * The navigation list, used by the sidebar and the mobile sheet. The active item sits on a soft
 * pill that slides between items (motion layoutId). Collapsed: icons only, names in tooltips and
 * for screen readers.
 */
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { activeItem, NAV } from "@/config/nav";
import { duration, usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function NavLinks({
  collapsed = false,
  pillId,
  onNavigate,
}: {
  collapsed?: boolean;
  /** Unique per list, so the sidebar and the sheet don't share a pill. */
  pillId: string;
  onNavigate?: () => void;
}) {
  const { role } = useAuth();
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();
  const current = activeItem(role, pathname)?.href;

  return (
    <ul className="flex flex-col gap-1">
      {NAV[role].map((item) => {
        const active = item.href === current;
        const link = (
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative isolate flex h-10 items-center gap-3 rounded-pill px-3 text-sm no-underline transition-colors",
              active
                ? "font-medium text-accent-text hover:text-accent-text"
                : "text-ink-body hover:bg-subtle hover:text-ink-heading",
              collapsed && "justify-center px-0",
            )}
          >
            {active ? (
              <motion.span
                layoutId={pillId}
                transition={reduced ? { duration: 0 } : { duration: duration.base, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 -z-10 rounded-pill bg-accent-soft"
              />
            ) : null}
            <item.icon aria-hidden className="size-4 shrink-0" />
            <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
          </Link>
        );
        return (
          <li key={item.href}>
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );
}
