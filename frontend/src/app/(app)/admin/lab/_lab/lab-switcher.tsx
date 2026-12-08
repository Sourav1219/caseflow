"use client";

/** The lab's demo picker: a small pill bar that stays at the top while you scroll a demo. */
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const DEMOS = [
  { href: "/admin/lab/day", label: "1  The clinic day" },
  { href: "/admin/lab/crowd", label: "2  One crowd" },
  { href: "/admin/lab/story", label: "3  Read the month" },
  { href: "/admin/lab/registers", label: "Complaints and diagnoses" },
  { href: "/admin/lab/activity", label: "Recent activity" },
  { href: "/admin/lab/staff", label: "Staff" },
  { href: "/admin/lab/audit", label: "Audit log" },
  { href: "/admin/lab/patients", label: "Patients" },
  { href: "/admin/lab/clinic", label: "Clinic settings" },
  { href: "/admin/lab/profile", label: "Profile" },
  { href: "/admin/lab/banner", label: "Banner art" },
];

export function LabSwitcher() {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard demos" className="mb-2 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-ink-muted">
        Dev-only design lab. Each page says whether it uses sample or live data.
      </p>
      <div className="inline-flex max-w-full overflow-x-auto rounded-pill border border-line bg-card p-1">
        {DEMOS.map((demo) => {
          const active = pathname === demo.href;
          return (
            <Link
              key={demo.href}
              href={demo.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative h-8 rounded-pill px-3.5 text-xs leading-8 font-medium whitespace-pre text-ink-muted hover:text-ink-heading",
                active && "text-ink-heading",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="lab-demo"
                  className="absolute inset-0 rounded-pill bg-subtle shadow-highlight"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative">{demo.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
