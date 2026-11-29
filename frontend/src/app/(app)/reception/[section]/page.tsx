import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SectionPlaceholder } from "@/components/app/section-placeholder";
import { sectionItem, sectionSlugs } from "@/config/nav";

export function generateStaticParams() {
  return sectionSlugs("RECEPTIONIST").map((section) => ({ section }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  return { title: sectionItem("RECEPTIONIST", section)?.label ?? "Not found" };
}

export default async function ReceptionSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sectionItem("RECEPTIONIST", section)) notFound();
  return <SectionPlaceholder slug={section} />;
}
