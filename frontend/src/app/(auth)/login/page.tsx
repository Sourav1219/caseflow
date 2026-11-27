import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/placeholder-page";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <PlaceholderPage phase="Auth" title="Log in" description="The login form is built in the next phase." />
  );
}
