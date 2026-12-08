"use client";

/**
 * DashboardCard: a titled dashboard card with an optional "view all" link (arrow draws in on hover,
 * Skiper UI skiper99 ArrowIcon). `follow` puts it in MouseFollowCard (Skiper UI skiper61: a pine circle
 * trails the mouse) for the small side cards. Without data yet it shows a calm placeholder that says
 * what will appear here, never "nothing here" (which may not be true).
 */
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { MouseFollowCard } from "@/components/fx/mouse-follow-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DashboardCardProps {
  title: string;
  link?: { label: string; href: string };
  icon?: LucideIcon;
  /** What this card will show once its data is connected (when there are no children). */
  placeholder?: string;
  follow?: boolean;
  className?: string;
  children?: ReactNode;
}

export function DashboardCard({
  title,
  link,
  icon: Icon,
  placeholder,
  follow = false,
  className,
  children,
  content,
}: DashboardCardProps & { content?: ReactNode }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className={cn("font-display text-ink-heading", follow ? "text-xl" : "text-2xl")}>{title}</h2>
        {link ? (
          <Button asChild variant="ghost" size="sm" className="-mr-2 shrink-0">
            <Link href={link.href}>
              {link.label} <ArrowIcon />
            </Link>
          </Button>
        ) : null}
      </div>
      {children ?? content ?? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <span
            aria-hidden
            className="grid size-11 place-items-center rounded-md bg-accent-soft text-accent-text"
          >
            {Icon ? <Icon className="size-5" /> : null}
          </span>
          <p className="max-w-[16rem] text-sm text-ink-muted">{placeholder}</p>
        </div>
      )}
    </>
  );

  return follow ? (
    <MouseFollowCard className={cn("flex flex-col p-5", className)}>{body}</MouseFollowCard>
  ) : (
    <section
      className={cn("flex flex-col rounded-lg border border-line bg-card p-6 shadow-highlight", className)}
    >
      {body}
    </section>
  );
}
