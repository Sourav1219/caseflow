import { SiteHeader } from "@/components/app/site-header";

/** Patient portal. Placeholder shell; the real portal is built in Phase 11. */
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader tag="patient portal" links={[{ href: "/portal", label: "My records" }]} />
      <main className="mx-auto max-w-4xl px-4">{children}</main>
    </>
  );
}
