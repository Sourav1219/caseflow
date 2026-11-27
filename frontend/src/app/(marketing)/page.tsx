import { Suspense } from "react";

import { BackendStatus } from "@/components/app/backend-status";
import { PlaceholderPage } from "@/components/app/placeholder-page";

export default function LandingPage() {
  return (
    <PlaceholderPage
      phase="Landing"
      title="CaseFlow"
      description="Structured case taking for general-medicine clinics. The landing page is built in a later phase."
    >
      <Suspense fallback={<p className="text-sm text-muted-foreground">Checking backend…</p>}>
        <BackendStatus />
      </Suspense>
    </PlaceholderPage>
  );
}
