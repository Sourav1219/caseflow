/** Login and change-password: a centred card on the page background. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4">{children}</main>;
}
