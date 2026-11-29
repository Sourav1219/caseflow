/** Login and change-password: full-height pages without the app shell. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh">{children}</main>;
}
