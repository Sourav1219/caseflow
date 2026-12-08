"use client";

/** Page title and breadcrumbs on the left; search, theme, notifications and account on the right. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { ThemeToggle } from "@/components/app/theme-toggle";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { activeItem, pageTitle, subPageTitle } from "@/config/nav";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";

import { CommandMenu } from "./command-menu";
import { UserMenu } from "./user-menu";

export function TopBar({ menuButton }: { menuButton?: ReactNode }) {
  const { role } = useAuth();
  const pathname = usePathname();
  const title = pageTitle(role, pathname);
  const home = ROLE_HOME[role];
  const subPage = subPageTitle(role, pathname);
  const parent = activeItem(role, pathname)?.href;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-paper px-3 sm:px-6">
      {menuButton}
      <div className="mr-auto min-w-0">
        <h1 className="truncate font-sans text-base leading-tight font-semibold text-ink-heading">{title}</h1>
        <Breadcrumb className="hidden sm:block">
          <BreadcrumbList className="text-xs">
            <BreadcrumbItem>
              {pathname === home ? (
                <span>{ROLE_LABEL[role]}</span>
              ) : (
                <BreadcrumbLink asChild>
                  <Link href={home}>{ROLE_LABEL[role]}</Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {subPage && parent ? (
                <BreadcrumbLink asChild>
                  <Link href={parent}>{title}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{title}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {subPage ? (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{subPage}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : null}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <CommandMenu />
      <ThemeToggle />
      {/* No notifications bell until there's something to notify about (audit L07; notifications.tsx). */}
      <UserMenu />
    </header>
  );
}
