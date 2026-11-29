import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SectionPlaceholder } from "@/components/app/section-placeholder";
import { sectionItem, sectionSlugs } from "@/config/nav";

export function generateStaticParams() {
  return sectionSlugs("PATIENT").map((section) => ({ section }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  return { title: sectionItem("PATIENT", section)?.label ?? "Not found" };
}

export default async function PortalSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sectionItem("PATIENT", section)) notFound();
  return <SectionPlaceholder slug={section} />;
}
