import { Button } from "@/components/ui/button";

/** The backend didn't answer: say so instead of bouncing the user to the login page. */
export function ServerUnavailable() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="flex max-w-sm flex-col items-center gap-3">
        <h1 className="font-display text-3xl">Can&apos;t reach the server</h1>
        <p className="text-sm text-ink-muted">
          CaseFlow couldn&apos;t check who you are. Make sure the backend is running, then try again.
        </p>
        <Button asChild>
          {/* A plain link on purpose: it reloads from the server. */}
          <a href="">Try again</a>
        </Button>
      </div>
    </div>
  );
}
