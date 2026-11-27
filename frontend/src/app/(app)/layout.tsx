import { SiteHeader } from "@/components/app/site-header";

/**
 * Staff area (doctor, reception, admin). Placeholder shell: role guards and the real sidebar come
 * in Phase 6. Inside the app animation stays subtle (150-300 ms); no smooth scroll here.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader
        tag="staff"
        links={[
          { href: "/doctor", label: "Doctor" },
          { href: "/reception", label: "Reception" },
          { href: "/admin", label: "Admin" },
        ]}
      />
      <main className="mx-auto max-w-6xl px-4">{children}</main>
    </>
  );
}
