"use client";

/**
 * Link to a landing-page section ("/#features"). On the home page it scrolls there (smoothly with
 * Lenis); from other pages it navigates to the home page and the browser jumps to the hash.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

import { useLenis } from "@/components/fx/lenis-provider";

import { scrollToSection } from "./scroll";

export interface AnchorLinkProps extends Omit<ComponentProps<typeof Link>, "href"> {
  /** Section id without the "#". */
  section: string;
}

export function AnchorLink({ section, onClick, ...props }: AnchorLinkProps) {
  const lenis = useLenis();
  const pathname = usePathname();

  return (
    <Link
      href={`/#${section}`}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || pathname !== "/") return;
        if (scrollToSection(section, lenis)) event.preventDefault();
      }}
      {...props}
    />
  );
}
