"use client";

/** Body of a section that gets its real screen in a later phase. */
import { useAuth } from "@/components/auth/auth-provider";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { sectionItem } from "@/config/nav";

export function SectionPlaceholder({ slug }: { slug: string }) {
  const { role } = useAuth();
  const item = sectionItem(role, slug);
  if (!item) return null;
  return (
    <Empty className="rounded-lg border border-line bg-card py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <item.icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{item.label}</EmptyTitle>
        <EmptyDescription>{item.about} This screen is built in a later phase.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
